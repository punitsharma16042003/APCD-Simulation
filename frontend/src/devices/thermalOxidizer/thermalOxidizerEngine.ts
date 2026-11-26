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
import { THERMAL_OXIDIZER_PARAMETERS } from './thermalOxidizerParameters';

function solveThermalOxidizerCore(p: ParameterValues): CoreOutputs & {
  residenceTimeS: number;
  hotFlowM3s: number;
  chamberVolM3: number;
  fuelEnergyKw: number;
  vocHeatingCreditKw: number;
  netFuelNm3Hr: number;
  preheatTempC: number;
} {
  const D = Math.max(0.4, num(p, 'chamber_diameter', 1.6));
  const L = Math.max(0.8, num(p, 'chamber_length', 5.0));
  const Tcomb = clamp(num(p, 'combustion_temp', 820), 500, 1200);
  const o2Pct = clamp(num(p, 'oxygen_pct', 6.0), 0.5, 21.0);
  const hrPct = clamp(num(p, 'heat_recovery_pct', 70), 0, 96);
  const qNorm = Math.max(0.2, num(p, 'inlet_flow_nm3s', 2.5));
  const inletVocMg = Math.max(20, num(p, 'inlet_voc_mg', 2200));

  const T_in = 45; // assumed ambient exhaust inlet
  const T_K = Tcomb + 273.15;
  const chamberArea = (Math.PI * D * D) / 4;
  const chamberVolM3 = chamberArea * L;

  const hotFlowM3s = qNorm * (T_K / 273.15);
  const residenceTimeS = chamberVolM3 / hotFlowM3s;

  // Arrhenius representative VOC oxidation kinetics (calibrated: ~99.2% at 820°C, 1.0s, 6% O2)
  const A_pre = 5.8e7;
  const Ea = 148000; // J/mol
  const R = 8.314;
  const o2Term = Math.pow(o2Pct / 6.0, 0.55);
  const kRate = A_pre * o2Term * Math.exp(-Ea / (R * T_K));

  const efficiency = clamp((1 - Math.exp(-kRate * residenceTimeS)) * 100, 15, 99.99);
  const outletConc = inletVocMg * (1 - efficiency / 100);

  // Energy balance (kW): m_dot * Cp * (Tcomb - T_preheat) minus VOC LHV heat release (~42 MJ/kg)
  const massFlowKgS = qNorm * 1.293;
  const cpGas = 1.08; // kJ/(kg·K) avg flue gas
  const preheatTempC = T_in + (hrPct / 100) * (Tcomb - T_in);
  const grossHeatDutyKw = massFlowKgS * cpGas * Math.max(0, Tcomb - preheatTempC) * 1.06; // +6% shell loss
  const vocMassKgS = (inletVocMg * 1e-6) * qNorm * (efficiency / 100);
  const vocHeatingCreditKw = vocMassKgS * 42000; // 42,000 kJ/kg solvent LHV
  const fuelEnergyKw = Math.max(0, grossHeatDutyKw - vocHeatingCreditKw);
  const netFuelNm3Hr = (fuelEnergyKw * 3600) / 36500; // natural gas LHV ~36.5 MJ/Nm3

  // Fan ΔP increases with heat exchanger recovery effectiveness (more tubes/media)
  const velHot = hotFlowM3s / chamberArea;
  const airHot = getAirProperties(Tcomb);
  const hxDp = 350 + hrPct * 14;
  const pressureDropPa = hxDp + 0.5 * airHot.density * velHot * velHot * 3.5;

  const fanKw = calculateFanPowerKw(qNorm, pressureDropPa);
  const energyKw = fanKw; // electrical fan kW (fuel tracked in OPEX & intermediates)

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: residenceTimeS,
    specificLabel: 'Residence Time (τ)',
    specificUnit: 's',
    residenceTimeS,
    hotFlowM3s,
    chamberVolM3,
    fuelEnergyKw,
    vocHeatingCreditKw,
    netFuelNm3Hr,
    preheatTempC,
  };
}

export function simulateThermalOxidizer(params: ParameterValues): SimulationResult {
  const core = solveThermalOxidizerCore(params);
  const Tcomb = num(params, 'combustion_temp', 820);
  const o2Pct = num(params, 'oxygen_pct', 6.0);
  const qNorm = num(params, 'inlet_flow_nm3s', 2.5);
  const inletVoc = num(params, 'inlet_voc_mg', 2200);
  const targetDre = num(params, 'target_dre_pct', 99.0);

  const removalRateKgHr = (inletVoc * 1e-6) * qNorm * 3600 * (core.efficiency / 100);

  // Natural gas cost ~$0.38 / Nm3
  const fuelCostUsdHr = core.netFuelNm3Hr * 0.38;
  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    consumableCostUsdHr: fuelCostUsdHr + 1.2,
  });

  const hrPct = num(params, 'heat_recovery_pct', 70);
  const capitalCostEstimateUsd = Math.round(75000 + core.chamberVolM3 * 5500 + hrPct * 1100);

  const temps = [620, 660, 700, 740, 780, 820, 860, 900, 950, 1000];
  const points = temps.map((tVal) => {
    const sub = solveThermalOxidizerCore({ ...params, combustion_temp: tVal });
    return { x: tVal, y: Number(sub.efficiency.toFixed(3)), label: `${tVal} °C` };
  });

  const warnings: ValidationWarning[] = [];
  if (core.residenceTimeS < 0.5) {
    warnings.push({
      severity: 'error',
      code: 'TO_SHORT_RESIDENCE',
      message: `Hot residence time (${core.residenceTimeS.toFixed(2)} s) is < 0.50 s; increase chamber dimensions or lower flow rate.`,
      parameterKey: 'chamber_length',
    });
  }
  if (o2Pct < 3.0) {
    warnings.push({
      severity: 'error',
      code: 'TO_LOW_OXYGEN',
      message: `Excess O₂ (${o2Pct.toFixed(1)}%) < 3.0% risks incomplete combustion and elevated CO / soot emissions.`,
      parameterKey: 'oxygen_pct',
    });
  }
  if (Tcomb < 740) {
    warnings.push({
      severity: 'warning',
      code: 'TO_LOW_TEMP',
      message: `Temperature (${Tcomb} °C) < 740 °C lowers Arrhenius oxidation rate and threatens DRE.`,
      parameterKey: 'combustion_temp',
    });
  }
  if (inletVoc > 9500) {
    warnings.push({
      severity: 'error',
      code: 'TO_HIGH_LEL_RISK',
      message: `Inlet VOC (${inletVoc} mg/Nm³) approaches 25% LEL safety limit; dilution air required.`,
      parameterKey: 'inlet_voc_mg',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    THERMAL_OXIDIZER_PARAMETERS,
    params,
    core,
    solveThermalOxidizerCore,
    {
      combustion_temp: {
        physical: () =>
          `Hot flow = ${core.hotFlowM3s.toFixed(2)} m³/s, τ = ${core.residenceTimeS.toFixed(2)} s, aux fuel = ${core.netFuelNm3Hr.toFixed(1)} Nm³/hr.`,
        explanation:
          'Arrhenius oxidation rate rises exponentially with T, boosting DRE sharply while increasing natural gas burner demand.',
      },
      chamber_length: {
        physical: () =>
          `Chamber volume = ${core.chamberVolM3.toFixed(2)} m³, giving residence time τ = ${core.residenceTimeS.toFixed(2)} s.`,
        explanation:
          'Longer residence chambers extend dwell time τ linearly in exp(-k·τ) with minimal extra pressure drop.',
      },
      heat_recovery_pct: {
        physical: () =>
          `Preheat reaches ${core.preheatTempC.toFixed(0)} °C, cutting aux fuel load to ${core.fuelEnergyKw.toFixed(0)} kWth.`,
        explanation:
          'Higher heat recovery slashes natural gas operating cost dramatically while modestly increasing heat-exchanger ΔP and capital cost.',
      },
    }
  );

  const targetOutletMax = inletVoc * (1 - targetDre / 100);

  return {
    deviceId: 'thermal_oxidizer',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Arrhenius Kinetics & Thermal Balance) + Level 2 (Illustrative 3D Combustion)',
    collectionEfficiency: Number(core.efficiency.toFixed(3)),
    outletConcentration: Number(core.outletConc.toFixed(2)),
    outletUnit: 'mg/Nm³',
    inletConcentration: inletVoc,
    removalRateKgHr: Number(removalRateKgHr.toFixed(2)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: 0,
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Residence Time (τ)',
      value: Number(core.residenceTimeS.toFixed(2)),
      unit: 's',
      description: 'Actual gas dwell time inside the hot combustion zone.',
    },
    secondaryMetric: {
      label: 'Natural Gas Burn',
      value: Number(core.netFuelNm3Hr.toFixed(1)),
      unit: 'Nm³/hr',
    },
    intermediateValues: {
      residence_time: { label: 'Hot Residence Time (τ)', value: Number(core.residenceTimeS.toFixed(2)), unit: 's' },
      hot_flow: { label: 'Hot Gas Flow', value: Number(core.hotFlowM3s.toFixed(2)), unit: 'm³/s' },
      preheat_temp: { label: 'Preheat Outlet Temp', value: Math.round(core.preheatTempC), unit: '°C' },
      fuel_duty: { label: 'Net Burner Thermal Duty', value: Math.round(core.fuelEnergyKw), unit: 'kWth' },
      voc_credit: { label: 'VOC Self-Heating Credit', value: Math.round(core.vocHeatingCreditKw), unit: 'kWth' },
      fuel_flow: { label: 'Natural Gas Flow', value: Number(core.netFuelNm3Hr.toFixed(2)), unit: 'Nm³/hr' },
    },
    performanceCurve: {
      title: 'VOC Destruction Efficiency (DRE) vs Temperature',
      xLabel: 'Combustion Temperature (°C)',
      yLabel: 'Destruction Efficiency (%)',
      points,
    },
    warnings,
    compliance: evaluateGasCompliance(core.outletConc, 'mg/Nm³', targetOutletMax, [
      { name: 'EU IED TOC Limit', limit: 20 },
      { name: 'US EPA 98%+ / 20 mg/Nm³', limit: 20 },
    ]),
    parameterEffects,
  };
}
