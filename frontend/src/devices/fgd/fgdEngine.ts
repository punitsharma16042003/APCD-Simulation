import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  calculatePumpPowerKw,
  clamp,
  evaluateGasCompliance,
  getAirProperties,
  num,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { FGD_PARAMETERS } from './fgdParameters';

function solveFgdCore(p: ParameterValues): CoreOutputs & {
  superficialVelMs: number;
  slurryFlowM3Hr: number;
  ntu: number;
  caSrRatio: number;
  limestoneKgHr: number;
  gypsumKgHr: number;
  makeupWaterM3Hr: number;
  fanKw: number;
  pumpKw: number;
  normalFactor: number;
} {
  const D = Math.max(0.8, num(p, 'tower_diameter', 4.5));
  const Hs = Math.max(2.0, num(p, 'spray_zone_height', 9.0));
  const lg = Math.max(1.0, num(p, 'lg_ratio', 14.0)); // L/m3
  const ph = clamp(num(p, 'slurry_ph', 5.6), 3.8, 7.2);
  const Q = Math.max(1.0, num(p, 'gas_flow_rate', 50.0));
  const inletSo2Ppm = Math.max(10, num(p, 'inlet_so2_ppm', 1200));
  const T = num(p, 'gas_temperature', 140);

  const air = getAirProperties(T);
  const area = (Math.PI * D * D) / 4;
  const superficialVelMs = Q / area;

  const slurryFlowM3Hr = (Q * lg * 3600) / 1000;

  // pH enhancement factor (steep drop below pH 5.0 due to bisulfite back-pressure)
  const phFactor = clamp(0.45 + 0.55 * (1 / (1 + Math.exp(-(ph - 5.05) * 3.0))), 0.35, 1.15);
  // Concentration loading effect (slightly lower NTU at very high SO2 due to liquid film saturation)
  const loadFactor = Math.pow(1200 / Math.max(300, inletSo2Ppm), 0.14);

  const ntu = 2.45 * Math.pow(lg / 10, 0.72) * (Hs / 8.0) * phFactor * loadFactor * Math.pow(3.2 / clamp(superficialVelMs, 1.5, 6.0), 0.25);
  const efficiency = clamp((1 - Math.exp(-ntu)) * 100, 35, 99.3);

  // Open spray tower ΔP: gas distributor + slurry drag + chevron mist eliminator
  const pressureDropPa = 720 + 0.5 * air.density * superficialVelMs * superficialVelMs * (6.5 + 0.75 * lg);

  const fanKw = calculateFanPowerKw(Q, pressureDropPa);
  const pumpKw = calculatePumpPowerKw(slurryFlowM3Hr, 2.2);
  const energyKw = fanKw + pumpKw + 18; // incl. oxidation blower & agitators

  const outletConc = inletSo2Ppm * (1 - efficiency / 100);

  // Stoichiometry: SO2 MW = 64.06, CaCO3 MW = 100.09, Gypsum MW = 172.17
  const normalFlowNm3s = Q * air.normalFactor;
  const so2RemovedKgHr = (inletSo2Ppm * (64.06 / 22.414) * 1e-6) * normalFlowNm3s * 3600 * (efficiency / 100);
  const caSrRatio = 1.02 + Math.max(0, ph - 5.2) * 0.08;
  const limestoneKgHr = so2RemovedKgHr * (100.09 / 64.06) * caSrRatio;
  const gypsumKgHr = so2RemovedKgHr * (172.17 / 64.06);
  // Evaporation makeup water (~4% of gas mass for adiabatic saturation from T to ~52°C)
  const makeupWaterM3Hr = (Q * air.density * 3600 * 0.00045 * Math.max(10, T - 52)) / 20;

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: caSrRatio,
    specificLabel: 'Ca/S Ratio',
    specificUnit: 'mol/mol',
    superficialVelMs,
    slurryFlowM3Hr,
    ntu,
    caSrRatio,
    limestoneKgHr,
    gypsumKgHr,
    makeupWaterM3Hr,
    fanKw,
    pumpKw,
    normalFactor: air.normalFactor,
  };
}

export function simulateFgd(params: ParameterValues): SimulationResult {
  const core = solveFgdCore(params);
  const D = num(params, 'tower_diameter', 4.5);
  const Hs = num(params, 'spray_zone_height', 9.0);
  const Q = num(params, 'gas_flow_rate', 50.0);
  const inletSo2 = num(params, 'inlet_so2_ppm', 1200);
  const ph = num(params, 'slurry_ph', 5.6);
  const targetSo2 = num(params, 'target_outlet_so2', 60);

  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletSo2 * (64.06 / 22.414) * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  // Limestone $45/ton ($0.045/kg)
  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: core.makeupWaterM3Hr,
    consumableCostUsdHr: core.limestoneKgHr * 0.045 + 3.5,
  });

  const capitalCostEstimateUsd = Math.round(180000 + D * D * Hs * 2400);

  const lgSweep = [4, 6, 8, 10, 12, 14, 16, 18, 22, 25];
  const points = lgSweep.map((lgVal) => {
    const sub = solveFgdCore({ ...params, lg_ratio: lgVal });
    return { x: lgVal, y: Number(sub.efficiency.toFixed(2)), label: `L/G=${lgVal}` };
  });

  const warnings: ValidationWarning[] = [];
  if (core.superficialVelMs > 4.2) {
    warnings.push({
      severity: 'error',
      code: 'FGD_DROPLET_CARRYOVER',
      message: `Superficial velocity (${core.superficialVelMs.toFixed(2)} m/s) exceeds 4.2 m/s; risk of mist eliminator flooding and slurry carryover.`,
      parameterKey: 'tower_diameter',
    });
  }
  if (ph > 6.1) {
    warnings.push({
      severity: 'warning',
      code: 'FGD_SCALING_RISK',
      message: `Slurry pH (${ph.toFixed(1)}) > 6.1 accelerates CaSO₃/CaCO₃ scaling on spray headers and lowers limestone utilization.`,
      parameterKey: 'slurry_ph',
    });
  } else if (ph < 4.8) {
    warnings.push({
      severity: 'warning',
      code: 'FGD_LOW_PH',
      message: `Slurry pH (${ph.toFixed(1)}) < 4.8 reduces SO₂ absorption driving force and increases alloy corrosion.`,
      parameterKey: 'slurry_ph',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    FGD_PARAMETERS,
    params,
    core,
    solveFgdCore,
    {
      lg_ratio: {
        physical: () =>
          `Slurry recirculation = ${core.slurryFlowM3Hr.toFixed(0)} m³/hr; pump power = ${core.pumpKw.toFixed(1)} kW.`,
        explanation:
          'Higher L/G increases total droplet surface area and liquid alkalinity capacity per unit gas, boosting NTU and SO₂ absorption while consuming more pumping electricity.',
      },
      slurry_ph: {
        physical: () =>
          `pH ${ph.toFixed(1)} gives Ca/S = ${core.caSrRatio.toFixed(2)} and limestone feed ${core.limestoneKgHr.toFixed(1)} kg/hr.`,
        explanation:
          'Higher pH neutralizes absorbed sulfurous acid faster, boosting SO₂ removal, though above pH 6.1 excess CaCO₃ causes gypsum scaling.',
      },
      tower_diameter: {
        physical: () =>
          `Superficial velocity = ${core.superficialVelMs.toFixed(2)} m/s (target 2.5–4.0 m/s).`,
        explanation:
          'Larger absorber cross-section slows gas velocity, extending droplet residence time and reducing fan ΔP and mist eliminator carryover.',
      },
    }
  );

  return {
    deviceId: 'fgd',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Wet Limestone Mass Transfer) + Level 2 (Illustrative 3D Spray)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(1)),
    outletUnit: 'ppm',
    inletConcentration: inletSo2,
    removalRateKgHr: Number(removalRateKgHr.toFixed(2)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: Number(core.makeupWaterM3Hr.toFixed(2)),
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Reagent Ratio (Ca/S)',
      value: Number(core.caSrRatio.toFixed(2)),
      unit: 'mol/mol',
      description: 'Moles of CaCO₃ fed per mole of SO₂ captured.',
    },
    secondaryMetric: {
      label: 'Gypsum Byproduct',
      value: Number(core.gypsumKgHr.toFixed(1)),
      unit: 'kg/hr',
    },
    intermediateValues: {
      slurry_recirc: { label: 'Slurry Recirculation', value: Math.round(core.slurryFlowM3Hr), unit: 'm³/hr' },
      limestone_feed: { label: 'Limestone (CaCO₃) Feed', value: Number(core.limestoneKgHr.toFixed(1)), unit: 'kg/hr' },
      gypsum_rate: { label: 'Gypsum (CaSO₄·2H₂O) Rate', value: Number(core.gypsumKgHr.toFixed(1)), unit: 'kg/hr' },
      superficial_vel: { label: 'Tower Gas Velocity', value: Number(core.superficialVelMs.toFixed(2)), unit: 'm/s' },
      pump_kw: { label: 'Slurry Pump Power', value: Number(core.pumpKw.toFixed(1)), unit: 'kW' },
    },
    performanceCurve: {
      title: 'SO₂ Removal Efficiency vs L/G Ratio',
      xLabel: 'Liquid-to-Gas Ratio (L/m³)',
      yLabel: 'SO₂ Removal Efficiency (%)',
      points,
    },
    warnings,
    compliance: evaluateGasCompliance(core.outletConc, 'ppm', targetSo2, [
      { name: 'EU IED Large Combustion Plant', limit: 70 },
      { name: 'Strict Boiler Target', limit: 35 },
    ]),
    parameterEffects,
  };
}
