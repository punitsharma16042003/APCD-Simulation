import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  clamp,
  evaluateGasCompliance,
  getAirProperties,
  num,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { CARBON_PARAMETERS } from './carbonAdsorberParameters';

function solveCarbonCore(p: ParameterValues): CoreOutputs & {
  carbonMassKg: number;
  superficialVelMs: number;
  ebctS: number;
  breakthroughHr: number;
  mtzM: number;
  normalFactor: number;
} {
  const Hb = Math.max(0.2, num(p, 'bed_depth', 1.0));
  const D = Math.max(0.3, num(p, 'vessel_diameter', 2.0));
  const Q = Math.max(0.05, num(p, 'gas_flow_rate', 1.2));
  const T = num(p, 'gas_temperature', 32);
  const inletMg = Math.max(5, num(p, 'inlet_voc_mg', 450));
  const wePct = clamp(num(p, 'carbon_capacity_pct', 18), 2, 40);
  const cbTarget = clamp(num(p, 'target_outlet_voc', 20), 1, inletMg * 0.5);

  const air = getAirProperties(T);
  const area = (Math.PI * D * D) / 4;
  const bedVolM3 = area * Hb;
  const bulkDensity = 480; // kg/m3 typical GAC
  const carbonMassKg = bedVolM3 * bulkDensity;

  const superficialVelMs = Q / area;
  const ebctS = bedVolM3 / Q; // Empty Bed Contact Time (s)

  // Temperature penalty on equilibrium adsorption (van 't Hoff physical adsorption decline)
  const tempFactor = Math.exp(-0.018 * Math.max(0, T - 25));
  const weEff = (wePct / 100) * tempFactor;

  // Mass transfer rate constant kv (1/s)
  const kv = 12.5 * Math.pow(clamp(superficialVelMs / 0.35, 0.2, 2.5), 0.5);
  const cInKgM3 = (inletMg * 1e-6) * air.normalFactor;
  const massFluxKgS = cInKgM3 * Q;

  // Wheeler-Jonas breakthrough time (seconds -> hours)
  const stoichSec = (weEff * carbonMassKg) / Math.max(1e-9, massFluxKgS);
  const mtzDelaySec = ((weEff * bulkDensity) / (kv * Math.max(1e-9, cInKgM3))) * Math.log((inletMg - cbTarget) / cbTarget);
  const breakthroughHr = Math.max(0.5, (stoichSec - mtzDelaySec) / 3600);

  // Mass Transfer Zone length (m)
  const mtzM = clamp((superficialVelMs * 1.4) / (kv * 0.12), 0.08, 1.5);

  // Instantaneous removal efficiency while bed is active (depends on bed depth vs MTZ & EBCT)
  const bedCoverageRatio = Hb / mtzM;
  const efficiency = clamp((1 - Math.exp(-2.8 * bedCoverageRatio) * (T > 55 ? 2.5 : 1.0)) * 100, 60, 99.85);
  const outletConc = inletMg * (1 - efficiency / 100);

  // Ergun pressure drop (4 mm GAC pellet, voidage 0.42)
  const eps = 0.42;
  const dpPellet = 0.004;
  const viscousTerm = (150 * air.viscosity * superficialVelMs * Math.pow(1 - eps, 2)) / (Math.pow(eps, 3) * dpPellet * dpPellet);
  const inertialTerm = (1.75 * air.density * superficialVelMs * superficialVelMs * (1 - eps)) / (Math.pow(eps, 3) * dpPellet);
  const pressureDropPa = (viscousTerm + inertialTerm) * Hb + 120;

  const energyKw = calculateFanPowerKw(Q, pressureDropPa);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: breakthroughHr,
    specificLabel: 'Breakthrough Time',
    specificUnit: 'hr',
    carbonMassKg,
    superficialVelMs,
    ebctS,
    breakthroughHr,
    mtzM,
    normalFactor: air.normalFactor,
  };
}

export function simulateCarbonAdsorber(params: ParameterValues): SimulationResult {
  const core = solveCarbonCore(params);
  const Q = num(params, 'gas_flow_rate', 1.2);
  const T = num(params, 'gas_temperature', 32);
  const inletMg = num(params, 'inlet_voc_mg', 450);
  const targetVoc = num(params, 'target_outlet_voc', 20);

  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletMg * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  // Carbon replacement / regeneration cost ($3.20/kg GAC amortized over breakthrough cycle)
  const carbonCostPerHr = (core.carbonMassKg * 3.2) / Math.max(24, core.breakthroughHr);
  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    consumableCostUsdHr: carbonCostPerHr,
  });

  const capitalCostEstimateUsd = Math.round(14000 + core.carbonMassKg * 6.5);

  // Breakthrough curve (normalized C/C0 vs Operating Hours)
  const maxT = Math.max(24, core.breakthroughHr * 1.45);
  const points = Array.from({ length: 13 }, (_, idx) => {
    const t = (idx / 12) * maxT;
    const steepness = 8 / Math.max(10, core.breakthroughHr * 0.25);
    const ratio = 1 / (1 + Math.exp(-steepness * (t - core.breakthroughHr * 1.08)));
    const effAtT = clamp((1 - ratio) * 100, 0, 99.9);
    return { x: Number(t.toFixed(1)), y: Number(effAtT.toFixed(2)), label: `${t.toFixed(0)} hr` };
  });

  const warnings: ValidationWarning[] = [];
  if (core.superficialVelMs > 0.55) {
    warnings.push({
      severity: 'warning',
      code: 'CARBON_HIGH_VELOCITY',
      message: `Superficial velocity (${core.superficialVelMs.toFixed(2)} m/s) exceeds 0.55 m/s; risk of carbon attrition and short EBCT (${core.ebctS.toFixed(2)} s).`,
      parameterKey: 'vessel_diameter',
    });
  }
  if (T > 50) {
    warnings.push({
      severity: 'error',
      code: 'CARBON_HIGH_TEMP',
      message: `Inlet temperature (${T} °C) > 50 °C sharply reduces VOC equilibrium capacity and risks exothermic bed hot-spots.`,
      parameterKey: 'gas_temperature',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    CARBON_PARAMETERS,
    params,
    core,
    solveCarbonCore,
    {
      bed_depth: {
        physical: () =>
          `Bed holds ${core.carbonMassKg.toFixed(0)} kg GAC with EBCT = ${core.ebctS.toFixed(2)} s and breakthrough at ${core.breakthroughHr.toFixed(0)} hr.`,
        explanation:
          'Deeper beds add carbon inventory (extending breakthrough time proportionally) and provide margin over the mass transfer zone (MTZ), while increasing Ergun ΔP linearly.',
      },
      vessel_diameter: {
        physical: () =>
          `Superficial velocity = ${core.superficialVelMs.toFixed(2)} m/s; carbon mass = ${core.carbonMassKg.toFixed(0)} kg.`,
        explanation:
          'Wider vessels expand carbon mass as D² and lower superficial velocity as 1/D², dramatically cutting ΔP and extending breakthrough life.',
      },
      gas_flow_rate: {
        physical: () =>
          `Flow sets EBCT = ${core.ebctS.toFixed(2)} s and breakthrough = ${core.breakthroughHr.toFixed(0)} hr.`,
        explanation:
          'Higher airflow delivers VOC mass faster (reducing service time as 1/Q) and raises Ergun pressure drop.',
      },
    }
  );

  return {
    deviceId: 'carbon_adsorber',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Wheeler-Jonas & Ergun) + Level 2 (Illustrative 3D Bed Front)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(2)),
    outletUnit: 'mg/Nm³',
    inletConcentration: inletMg,
    removalRateKgHr: Number(removalRateKgHr.toFixed(3)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: 0,
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Breakthrough Time',
      value: Number(core.breakthroughHr.toFixed(1)),
      unit: 'hr',
      description: 'Operating hours until outlet VOC reaches breakthrough threshold.',
    },
    secondaryMetric: {
      label: 'Carbon Inventory',
      value: Math.round(core.carbonMassKg),
      unit: 'kg',
    },
    intermediateValues: {
      carbon_mass: { label: 'GAC Mass', value: Math.round(core.carbonMassKg), unit: 'kg' },
      ebct: { label: 'Empty Bed Contact Time', value: Number(core.ebctS.toFixed(2)), unit: 's' },
      superficial_vel: { label: 'Superficial Velocity', value: Number(core.superficialVelMs.toFixed(3)), unit: 'm/s' },
      mtz_len: { label: 'Mass Transfer Zone (MTZ)', value: Number(core.mtzM.toFixed(2)), unit: 'm' },
    },
    performanceCurve: {
      title: 'Adsorption Efficiency Over Cycle Time (Breakthrough Curve)',
      xLabel: 'Operating Time (hr)',
      yLabel: 'VOC Removal Efficiency (%)',
      points,
    },
    warnings,
    compliance: evaluateGasCompliance(core.outletConc, 'mg/Nm³', targetVoc, [
      { name: 'EU IED VOC Limit', limit: 20 },
      { name: 'CPCB / Typical Solvent Limit', limit: 50 },
    ]),
    parameterEffects,
  };
}
