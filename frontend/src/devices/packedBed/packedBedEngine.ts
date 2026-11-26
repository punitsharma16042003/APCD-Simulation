import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  calculatePumpPowerKw,
  clamp,
  evaluateGasCompliance,
  getAirProperties,
  num,
  str,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { PACKED_BED_PARAMETERS } from './packedBedParameters';

const PACKING_PROPS: Record<string, { name: string; areaM2M3: number; fp: number; voidFrac: number }> = {
  pall_50: { name: '50mm Pall Rings', areaM2M2: 102, areaM2M3: 102, fp: 85, voidFrac: 0.94 } as never,
  saddle_38: { name: '38mm Saddles', areaM2M3: 145, fp: 110, voidFrac: 0.90 },
  structured_250: { name: 'Structured 250Y', areaM2M3: 250, fp: 65, voidFrac: 0.96 },
};
PACKING_PROPS.pall_50 = { name: '50mm Pall Rings', areaM2M3: 102, fp: 85, voidFrac: 0.94 };

function solvePackedBedCore(p: ParameterValues): CoreOutputs & {
  superficialVelMs: number;
  floodingPct: number;
  ntu: number;
  hogM: number;
  lgRatioLM3: number;
  fanKw: number;
  pumpKw: number;
  normalFactor: number;
} {
  const D = Math.max(0.3, num(p, 'tower_diameter', 1.6));
  const Z = Math.max(0.4, num(p, 'packing_height', 3.5));
  const Q = Math.max(0.1, num(p, 'gas_flow_rate', 3.2));
  const L_m3hr = Math.max(0.5, num(p, 'liquid_flow_rate', 28));
  const T = num(p, 'gas_temperature', 45);
  const inletPpm = Math.max(1, num(p, 'inlet_gas_ppm', 500));
  const packKey = str(p, 'packing_type', 'pall_50');
  const pack = PACKING_PROPS[packKey] ?? PACKING_PROPS.pall_50;

  const air = getAirProperties(T);
  const area = (Math.PI * D * D) / 4;
  const superficialVelMs = Q / area;

  const L_m3s = L_m3hr / 3600;
  const lgRatioLM3 = (L_m3s / Q) * 1000; // L/m3

  // Simplified Sherwood/Eckert flooding velocity estimate (m/s)
  const vFlood = clamp(3.6 / Math.pow(pack.fp / 85, 0.35) / Math.pow(1 + 0.12 * lgRatioLM3, 0.5), 1.4, 5.2);
  const floodingPct = (superficialVelMs / vFlood) * 100;

  // Overall height of a gas transfer unit (HOG, m): decreases with packing area & wetting, rises slightly with gas velocity
  const wettingFactor = clamp(Math.pow(lgRatioLM3 / 2.0, 0.25), 0.55, 1.35);
  const areaFactor = pack.areaM2M3 / 102;
  const hogM = clamp((0.88 * Math.pow(superficialVelMs / 1.5, 0.28)) / (areaFactor * wettingFactor), 0.25, 2.2);

  const ntu = Z / hogM;
  const efficiency = clamp((1 - Math.exp(-ntu)) * 100, 10, 99.99);

  // Irrigated bed pressure drop (Pa): scales with Z, Fp, v_s^2, and flooding proximity
  const floodMultiplier = floodingPct > 70 ? 1 + Math.pow((floodingPct - 70) / 25, 2) : 1.0;
  const dpPerM = 0.85 * pack.fp * air.density * superficialVelMs * superficialVelMs * (1 + 0.14 * lgRatioLM3) * floodMultiplier;
  const pressureDropPa = clamp(dpPerM * Z + 140, 80, 18000);

  const fanKw = calculateFanPowerKw(Q, pressureDropPa);
  const pumpKw = calculatePumpPowerKw(L_m3hr, 1.4 + Z * 0.1);
  const energyKw = fanKw + pumpKw;
  const outletConc = inletPpm * (1 - efficiency / 100);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: ntu,
    specificLabel: 'Transfer Units (NTU)',
    specificUnit: 'NTU',
    superficialVelMs,
    floodingPct,
    ntu,
    hogM,
    lgRatioLM3,
    fanKw,
    pumpKw,
    normalFactor: air.normalFactor,
  };
}

export function simulatePackedBed(params: ParameterValues): SimulationResult {
  const core = solvePackedBedCore(params);
  const D = num(params, 'tower_diameter', 1.6);
  const Z = num(params, 'packing_height', 3.5);
  const Q = num(params, 'gas_flow_rate', 3.2);
  const L_m3hr = num(params, 'liquid_flow_rate', 28);
  const inletPpm = num(params, 'inlet_gas_ppm', 500);
  const targetPpm = num(params, 'target_outlet_ppm', 15);

  // Convert ppm (approx HCl MW 36.46 g/mol at Nm3 = 22.414 L/mol) to kg/hr removed
  const normalFlowNm3s = Q * core.normalFactor;
  const inletMgNm3 = inletPpm * (36.46 / 22.414);
  const removalRateKgHr = (inletMgNm3 * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: L_m3hr * 0.08, // blowdown + evaporation makeup
    consumableCostUsdHr: 1.2 + removalRateKgHr * 0.35, // caustic reagent
  });

  const capitalCostEstimateUsd = Math.round(18000 + D * D * Z * 3200);

  const heights = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0];
  const points = heights.map((zVal) => ({
    x: zVal,
    y: Number((clamp((1 - Math.exp(-zVal / core.hogM)) * 100, 0, 99.99)).toFixed(2)),
    label: `Z=${zVal} m`,
  }));

  const warnings: ValidationWarning[] = [];
  if (core.floodingPct > 85) {
    warnings.push({
      severity: 'error',
      code: 'TOWER_FLOODING',
      message: `Tower operating at ${core.floodingPct.toFixed(0)}% of flooding velocity! Liquid entrainment and severe ΔP spike will occur; widen tower diameter.`,
      parameterKey: 'tower_diameter',
    });
  } else if (core.floodingPct > 70) {
    warnings.push({
      severity: 'warning',
      code: 'HIGH_FLOODING_APPROACH',
      message: `Operating at ${core.floodingPct.toFixed(0)}% of flooding limit (recommended < 70%).`,
      parameterKey: 'tower_diameter',
    });
  }
  if (core.lgRatioLM3 < 0.8) {
    warnings.push({
      severity: 'warning',
      code: 'LOW_PACKING_WETTING',
      message: `L/G ratio (${core.lgRatioLM3.toFixed(2)} L/m³) may insufficiently wet packing media.`,
      parameterKey: 'liquid_flow_rate',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    PACKED_BED_PARAMETERS,
    params,
    core,
    solvePackedBedCore,
    {
      tower_diameter: {
        physical: () =>
          `Superficial gas velocity = ${core.superficialVelMs.toFixed(2)} m/s (${core.floodingPct.toFixed(0)}% of flooding).`,
        explanation:
          'Widening the tower reduces gas velocity as 1/D², sharply lowering pressure drop and pulling the column away from hydraulic flooding.',
      },
      packing_height: {
        physical: () =>
          `Bed height provides ${core.ntu.toFixed(2)} transfer units (H_OG = ${core.hogM.toFixed(2)} m).`,
        explanation:
          'Increasing packing height adds NTU proportionally (NTU = Z / H_OG), driving exponential outlet concentration reduction while increasing ΔP linearly.',
      },
      liquid_flow_rate: {
        physical: () =>
          `Liquid irrigation gives L/G = ${core.lgRatioLM3.toFixed(2)} L/m³ and pump power ${core.pumpKw.toFixed(2)} kW.`,
        explanation:
          'Higher solvent circulation improves packing wetting and mass transfer rate (lowering H_OG) while modestly raising irrigated bed ΔP and pumping energy.',
      },
    }
  );

  return {
    deviceId: 'packed_bed',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (HTU–NTU Mass Transfer) + Level 2 (Illustrative Counter-Current Flow)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(2)),
    outletUnit: 'ppm',
    inletConcentration: inletPpm,
    removalRateKgHr: Number(removalRateKgHr.toFixed(3)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: Number(L_m3hr.toFixed(2)),
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Transfer Units (NTU)',
      value: Number(core.ntu.toFixed(2)),
      unit: 'NTU',
      description: 'Number of gas-phase mass transfer units (Z / H_OG).',
    },
    secondaryMetric: {
      label: 'Flooding Approach',
      value: Number(core.floodingPct.toFixed(0)),
      unit: '%',
    },
    intermediateValues: {
      superficial_vel: { label: 'Superficial Gas Vel', value: Number(core.superficialVelMs.toFixed(2)), unit: 'm/s' },
      flooding_pct: { label: '% of Flooding Velocity', value: Number(core.floodingPct.toFixed(1)), unit: '%' },
      hog: { label: 'Height of Transfer Unit (H_OG)', value: Number(core.hogM.toFixed(2)), unit: 'm' },
      lg_ratio: { label: 'L/G Ratio', value: Number(core.lgRatioLM3.toFixed(2)), unit: 'L/m³' },
      fan_kw: { label: 'Fan Power', value: Number(core.fanKw.toFixed(2)), unit: 'kW' },
      pump_kw: { label: 'Recirculation Pump Power', value: Number(core.pumpKw.toFixed(2)), unit: 'kW' },
    },
    performanceCurve: {
      title: 'Gas Absorption Efficiency vs Packing Height (Z)',
      xLabel: 'Packing Height (m)',
      yLabel: 'Removal Efficiency (%)',
      points,
    },
    warnings,
    compliance: evaluateGasCompliance(core.outletConc, 'ppm', targetPpm, [
      { name: 'US EPA HCl Limit', limit: 20 },
      { name: 'EU IED Daily Avg', limit: 10 },
    ]),
    parameterEffects,
  };
}
