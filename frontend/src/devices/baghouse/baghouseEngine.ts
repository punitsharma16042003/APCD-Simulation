import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  clamp,
  evaluateParticulateCompliance,
  getAirProperties,
  num,
  str,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { BAGHOUSE_PARAMETERS } from './baghouseParameters';

const FABRIC_PROPS: Record<
  string,
  { name: string; maxTempC: number; k1Factor: number; basePenetration: number; bagCostUsd: number }
> = {
  polyester: { name: 'Polyester Felt', maxTempC: 135, k1Factor: 1.0, basePenetration: 0.0045, bagCostUsd: 32 },
  nomex: { name: 'Nomex Aramid', maxTempC: 204, k1Factor: 1.08, basePenetration: 0.0038, bagCostUsd: 68 },
  ptfe: { name: 'ePTFE Membrane', maxTempC: 260, k1Factor: 0.78, basePenetration: 0.0008, bagCostUsd: 135 },
  fiberglass: { name: 'Fiberglass Woven', maxTempC: 260, k1Factor: 1.15, basePenetration: 0.006, bagCostUsd: 58 },
};

function solveBaghouseCore(p: ParameterValues): CoreOutputs & {
  clothArea: number;
  airToClothMMin: number;
  filtrationVelMs: number;
  cakeLoadKgM2: number;
  cleaningFreqHr: number;
  dpCleanPa: number;
  dpCakePa: number;
  maxTempC: number;
  compressedAirKw: number;
  normalFactor: number;
} {
  const nBags = Math.max(2, Math.round(num(p, 'num_bags', 24)));
  const db = Math.max(0.08, num(p, 'bag_diameter', 0.15));
  const lb = Math.max(0.5, num(p, 'bag_length', 3.0));
  const Q = Math.max(0.05, num(p, 'gas_flow_rate', 1.2));
  const T = num(p, 'gas_temperature', 130);
  const cleanIntMin = Math.max(1, num(p, 'cleaning_interval', 12));
  const inletPm = Math.max(10, num(p, 'inlet_pm', 3500));
  const dpUm = Math.max(0.2, num(p, 'particle_diameter', 3.5));
  const fabricKey = str(p, 'fabric_type', 'polyester');
  const fab = FABRIC_PROPS[fabricKey] ?? FABRIC_PROPS.polyester;

  const air = getAirProperties(T);
  const clothArea = nBags * Math.PI * db * lb;
  const filtrationVelMs = Q / clothArea; // m/s
  const airToClothMMin = filtrationVelMs * 60; // m/min

  // Specific resistance K1 (Pa·s/m) adjusted for gas viscosity
  const viscRatio = air.viscosity / 1.85e-5;
  const K1 = 18500 * fab.k1Factor * viscRatio;

  // Kozeny-Carman-inspired dust cake specific resistance K2 (Pa·s·m/kg): finer dust = higher K2
  const K2 = (1.65e5 * viscRatio) / Math.pow(clamp(dpUm, 0.4, 25) / 3.5, 0.85);

  // Dust mass deposited per m2 over half-cycle average
  const inletKgM3 = (inletPm * 1e-6) * air.normalFactor;
  const cycleSeconds = cleanIntMin * 60;
  const peakCakeKgM2 = inletKgM3 * filtrationVelMs * cycleSeconds;
  const avgCakeKgM2 = peakCakeKgM2 * 0.55;

  const dpCleanPa = K1 * filtrationVelMs;
  const dpCakePa = K2 * avgCakeKgM2 * filtrationVelMs;
  const pressureDropPa = dpCleanPa + dpCakePa;

  // Collection efficiency: high base media capture + cake straining, slight bleed-through penalty at excessive A/C or submicron
  const acPenalty = airToClothMMin > 1.8 ? 1 + (airToClothMMin - 1.8) * 1.4 : 1.0;
  const sizeFactor = dpUm < 1.5 ? 1.5 / Math.max(0.3, dpUm) : 1.0;
  const penetration = fab.basePenetration * acPenalty * Math.pow(sizeFactor, 0.45) * Math.exp(-0.8 * avgCakeKgM2);
  const efficiency = clamp((1 - penetration) * 100, 90, 99.98);

  const cleaningFreqHr = 60 / cleanIntMin;
  // Pulse-jet compressed air power (approx 0.04 kW per bag-pulse/min scaled)
  const compressedAirKw = (nBags * cleaningFreqHr * 0.012);
  const fanKw = calculateFanPowerKw(Q, pressureDropPa);
  const energyKw = fanKw + compressedAirKw;
  const outletConc = inletPm * (1 - efficiency / 100);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: airToClothMMin,
    specificLabel: 'Air-to-Cloth',
    specificUnit: 'm/min',
    clothArea,
    airToClothMMin,
    filtrationVelMs,
    cakeLoadKgM2: peakCakeKgM2,
    cleaningFreqHr,
    dpCleanPa,
    dpCakePa,
    maxTempC: fab.maxTempC,
    compressedAirKw,
    normalFactor: air.normalFactor,
  };
}

export function simulateBaghouse(params: ParameterValues): SimulationResult {
  const core = solveBaghouseCore(params);
  const nBags = Math.round(num(params, 'num_bags', 24));
  const Q = num(params, 'gas_flow_rate', 1.2);
  const T = num(params, 'gas_temperature', 130);
  const inletPm = num(params, 'inlet_pm', 3500);
  const fabricKey = str(params, 'fabric_type', 'polyester');
  const fab = FABRIC_PROPS[fabricKey] ?? FABRIC_PROPS.polyester;
  const maxDp = num(params, 'max_pressure_drop', 1600);
  const targetPm = num(params, 'target_outlet_pm', 15);

  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletPm * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  // Bag replacement amortized hourly + maintenance
  const bagSetCost = nBags * fab.bagCostUsd;
  const hourlyConsumables = bagSetCost / (8000 * 2.5) + 0.55;
  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: 0,
    consumableCostUsdHr: hourlyConsumables,
  });

  const capitalCostEstimateUsd = Math.round(14500 + core.clothArea * 210 + bagSetCost * 1.4);

  // Efficiency vs Particle Size curve
  const sizes = [0.3, 0.5, 1, 2, 3, 5, 10, 20];
  const points = sizes.map((d) => {
    const sizePenalty = d < 1.5 ? Math.pow(1.5 / d, 0.45) : Math.pow(1.5 / d, 0.25);
    const eff = clamp((1 - fab.basePenetration * sizePenalty) * 100, 92, 99.99);
    return { x: d, y: Number(eff.toFixed(3)), label: `${d} µm` };
  });

  const warnings: ValidationWarning[] = [];
  if (T > fab.maxTempC) {
    warnings.push({
      severity: 'error',
      code: 'BAGHOUSE_TEMP_EXCEEDED',
      message: `Gas temperature (${T} °C) exceeds ${fab.name} thermal limit (${fab.maxTempC} °C). Risk of bag melt/burnout!`,
      parameterKey: 'gas_temperature',
    });
  }
  if (core.airToClothMMin > 2.0) {
    warnings.push({
      severity: 'error',
      code: 'HIGH_AIR_TO_CLOTH',
      message: `Air-to-cloth ratio (${core.airToClothMMin.toFixed(2)} m/min) is above 2.0 m/min; causes high ΔP, dust penetration, and rapid bag blinding.`,
      parameterKey: 'num_bags',
    });
  } else if (core.airToClothMMin < 0.5) {
    warnings.push({
      severity: 'warning',
      code: 'OVERSIZED_BAGHOUSE',
      message: `Air-to-cloth ratio (${core.airToClothMMin.toFixed(2)} m/min) is very low (<0.5 m/min); equipment is oversized.`,
      parameterKey: 'num_bags',
    });
  }
  if (core.pressureDropPa > maxDp) {
    warnings.push({
      severity: 'warning',
      code: 'EXCEEDS_MAX_DP',
      message: `Pressure drop (${core.pressureDropPa.toFixed(0)} Pa) exceeds target (${maxDp} Pa). Reduce cleaning interval or add bags.`,
      parameterKey: 'cleaning_interval',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    BAGHOUSE_PARAMETERS,
    params,
    core,
    solveBaghouseCore,
    {
      num_bags: {
        physical: (val) =>
          `${val} bags yield ${core.clothArea.toFixed(1)} m² total filter area and A/C ratio = ${core.airToClothMMin.toFixed(2)} m/min.`,
        explanation:
          'Adding filter bags expands cloth surface area A_cloth, lowering filtration velocity V_f proportionally and reducing both media drag and dust-cake ΔP (which scales ~V_f² through cake thickness).',
        indicators: () => [
          { label: 'Total Cloth Area', value: core.clothArea.toFixed(1), unit: 'm²' },
          { label: 'Air-to-Cloth Ratio', value: core.airToClothMMin.toFixed(2), unit: 'm/min' },
        ],
      },
      bag_diameter: {
        physical: (val) =>
          `Bag diameter ${Number(val).toFixed(2)} m contributes to ${core.clothArea.toFixed(1)} m² filter cloth area.`,
        explanation:
          'Larger bag diameters increase perimeter cloth area per bag, decreasing A/C ratio and ΔP, though overly wide bags reduce packing density inside the housing.',
      },
      bag_length: {
        physical: (val) =>
          `Bag length ${Number(val).toFixed(2)} m provides ${(Math.PI * num(params, 'bag_diameter', 0.15) * Number(val)).toFixed(2)} m² per bag.`,
        explanation:
          'Longer bags increase filter area vertically without expanding footprint, lowering A/C ratio, though very long bags (>6 m) require higher pulse-jet pressure to clean the bottom.',
      },
      gas_flow_rate: {
        physical: (val) =>
          `Flow ${val} m³/s produces filtration velocity ${(core.filtrationVelMs * 100).toFixed(2)} cm/s (A/C = ${core.airToClothMMin.toFixed(2)} m/min).`,
        explanation:
          'Increasing gas flow raises A/C ratio linearly and accelerates cake buildup per cycle, increasing ΔP nonlinearly and slightly increasing media bleed-through.',
      },
      cleaning_interval: {
        physical: (val) =>
          `Cleaning every ${val} min (${core.cleaningFreqHr.toFixed(1)} cycles/hr) accumulates ${core.cakeLoadKgM2.toFixed(3)} kg/m² peak cake.`,
        explanation:
          'Longer intervals build a thicker dust cake (higher ΔP_cake = ${core.dpCakePa.toFixed(0)} Pa), whereas very short intervals consume extra compressed air and accelerate flex-fatigue wear.',
        indicators: () => [
          { label: 'Peak Cake Mass', value: core.cakeLoadKgM2.toFixed(3), unit: 'kg/m²' },
          { label: 'Cake ΔP', value: core.dpCakePa.toFixed(0), unit: 'Pa' },
          { label: 'Cleaning Freq', value: core.cleaningFreqHr.toFixed(1), unit: '/hr' },
        ],
      },
      fabric_type: {
        physical: () =>
          `${fab.name} rated up to ${fab.maxTempC} °C with media ΔP ${core.dpCleanPa.toFixed(0)} Pa.`,
        explanation:
          'Surface-filtration membranes like ePTFE achieve ultra-low outlet emissions and lower residual drag than depth-loading felts.',
        warning: () =>
          T > fab.maxTempC ? `Temperature ${T} °C exceeds ${fab.maxTempC} °C limit for ${fab.name}!` : null,
      },
    }
  );

  return {
    deviceId: 'baghouse',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Engineering Correlation) + Level 2 (Illustrative 3D Flow)',
    collectionEfficiency: Number(core.efficiency.toFixed(3)),
    outletConcentration: Number(core.outletConc.toFixed(2)),
    outletUnit: 'mg/Nm³',
    inletConcentration: inletPm,
    removalRateKgHr: Number(removalRateKgHr.toFixed(3)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: 0,
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Air-to-Cloth Ratio',
      value: Number(core.airToClothMMin.toFixed(2)),
      unit: 'm/min',
      description: 'Superficial gas velocity through fabric cloth (ideal 0.8 – 1.8 m/min).',
    },
    secondaryMetric: {
      label: 'Filter Area',
      value: Number(core.clothArea.toFixed(1)),
      unit: 'm²',
    },
    intermediateValues: {
      cloth_area: { label: 'Total Filter Surface Area', value: Number(core.clothArea.toFixed(2)), unit: 'm²' },
      air_to_cloth: { label: 'Air-to-Cloth Ratio', value: Number(core.airToClothMMin.toFixed(2)), unit: 'm/min' },
      cleaning_freq: { label: 'Cleaning Frequency', value: Number(core.cleaningFreqHr.toFixed(1)), unit: 'cycles/hr' },
      dp_clean: { label: 'Residual Fabric ΔP', value: Number(core.dpCleanPa.toFixed(0)), unit: 'Pa' },
      dp_cake: { label: 'Dust Cake ΔP (avg)', value: Number(core.dpCakePa.toFixed(0)), unit: 'Pa' },
      peak_cake: { label: 'Peak Cake Loading', value: Number(core.cakeLoadKgM2.toFixed(3)), unit: 'kg/m²' },
      fabric_max_temp: { label: 'Fabric Thermal Rating', value: fab.maxTempC, unit: '°C' },
      pulse_power: { label: 'Compressed Air Power', value: Number(core.compressedAirKw.toFixed(2)), unit: 'kW' },
    },
    performanceCurve: {
      title: 'Sub-Micron to Coarse Filtration Efficiency',
      xLabel: 'Particle Diameter (µm)',
      yLabel: 'Collection Efficiency (%)',
      xLog: true,
      points,
    },
    warnings,
    compliance: evaluateParticulateCompliance(core.outletConc, targetPm),
    parameterEffects,
  };
}
