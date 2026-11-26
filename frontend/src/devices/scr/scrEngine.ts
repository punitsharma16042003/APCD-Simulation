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
import { SCR_PARAMETERS } from './scrParameters';

function solveScrCore(p: ParameterValues): CoreOutputs & {
  spaceVelocityHr: number;
  faceVelocityMs: number;
  nh3SlipPpm: number;
  nh3FeedKgHr: number;
  activityFactor: number;
  normalFactor: number;
} {
  const Vcat = Math.max(0.2, num(p, 'catalyst_volume', 8.5));
  const W = Math.max(0.5, num(p, 'reactor_width', 3.0));
  const layers = Math.max(1, Math.round(num(p, 'catalyst_layers', 2)));
  const T = num(p, 'gas_temperature', 350);
  const alpha = clamp(num(p, 'nh3_nox_ratio', 0.94), 0.3, 1.3);
  const Q = Math.max(0.5, num(p, 'gas_flow_rate', 25.0));
  const inletNox = Math.max(5, num(p, 'inlet_nox_ppm', 320));

  const air = getAirProperties(T);
  const qNormHr = Q * air.normalFactor * 3600;
  const spaceVelocityHr = qNormHr / Vcat;

  const faceVelocityMs = Q / (W * W);

  // V2O5-WO3/TiO2 temperature activity bell curve: peak at 360°C, sharp drop < 260°C, thermal sintering > 430°C
  const tempDiff = T - 360;
  const activityFactor =
    T < 360
      ? Math.exp(-Math.pow(tempDiff / 88, 2))
      : Math.exp(-Math.pow(tempDiff / 110, 2));

  // Rate constant k_ref ≈ 14,500 hr-1 at 360°C
  const kEff = 14500 * activityFactor;
  const kineticEff = 1 - Math.exp(-kEff / Math.max(200, spaceVelocityHr));

  // Stoichiometric limit from NH3/NOx molar ratio alpha (accounting for mixing dispersion)
  const stoichCap = alpha * 0.992;
  const efficiencyFrac = clamp(Math.min(kineticEff, stoichCap) * (1 - 0.02 * Math.exp(-3 * (alpha - kineticEff + 0.2))), 0.05, 0.975);
  const efficiency = efficiencyFrac * 100;

  const outletConc = inletNox * (1 - efficiencyFrac);
  const nh3SlipPpm = Math.max(0.2, (alpha - efficiencyFrac) * inletNox);

  // Ammonia feed rate (kg/hr) — NOx basis MW 30/46 molar equivalent: 1 mol NH3 (17.03 g) per mol NOx
  const normalFlowNm3s = Q * air.normalFactor;
  const noxMolHr = (inletNox * 1e-6) * (normalFlowNm3s * 3600 / 0.022414);
  const nh3FeedKgHr = noxMolHr * alpha * 0.01703;

  // Honeycomb channel pressure drop (Pa)
  const bedDepth = Vcat / (W * W);
  const pressureDropPa = 180 + layers * 95 + 0.5 * air.density * faceVelocityMs * faceVelocityMs * (3.2 + 8.5 * bedDepth);
  const energyKw = calculateFanPowerKw(Q, pressureDropPa) + 2.5; // NH3 vaporizer & blower

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: nh3SlipPpm,
    specificLabel: 'NH₃ Slip',
    specificUnit: 'ppm',
    spaceVelocityHr,
    faceVelocityMs,
    nh3SlipPpm,
    nh3FeedKgHr,
    activityFactor,
    normalFactor: air.normalFactor,
  };
}

export function simulateScr(params: ParameterValues): SimulationResult {
  const core = solveScrCore(params);
  const Vcat = num(params, 'catalyst_volume', 8.5);
  const T = num(params, 'gas_temperature', 350);
  const Q = num(params, 'gas_flow_rate', 25.0);
  const inletNox = num(params, 'inlet_nox_ppm', 320);
  const targetNox = num(params, 'target_outlet_nox', 30);

  const normalFlowNm3s = Q * core.normalFactor;
  // NOx reported as NO2 equivalent (MW 46.01)
  const removalRateKgHr = (inletNox * (46.01 / 22.414) * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  // Anhydrous/aqueous ammonia $0.85/kg + catalyst amortization
  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    consumableCostUsdHr: core.nh3FeedKgHr * 0.85 + Vcat * 0.35,
  });

  const capitalCostEstimateUsd = Math.round(55000 + Vcat * 16500);

  // Temperature vs NOx Conversion Curve
  const temps = [200, 240, 280, 310, 340, 360, 380, 410, 440, 470];
  const points = temps.map((tVal) => {
    const sub = solveScrCore({ ...params, gas_temperature: tVal });
    return { x: tVal, y: Number(sub.efficiency.toFixed(2)), label: `${tVal} °C` };
  });

  const warnings: ValidationWarning[] = [];
  if (T < 280) {
    warnings.push({
      severity: 'error',
      code: 'SCR_ABS_FOULING',
      message: `Temperature (${T} °C) < 280 °C drops catalyst activity (${(core.activityFactor * 100).toFixed(0)}%) and forms sticky ammonium bisulfate (ABS) fouling.`,
      parameterKey: 'gas_temperature',
    });
  } else if (T > 430) {
    warnings.push({
      severity: 'warning',
      code: 'SCR_CATALYST_SINTERING',
      message: `Temperature (${T} °C) > 430 °C accelerates V₂O₅ catalyst thermal sintering and NH₃ oxidation.`,
      parameterKey: 'gas_temperature',
    });
  }
  if (core.nh3SlipPpm > 10) {
    warnings.push({
      severity: 'error',
      code: 'SCR_EXCESS_NH3_SLIP',
      message: `Predicted NH₃ slip (${core.nh3SlipPpm.toFixed(1)} ppm) exceeds 10 ppm! Reduce NH₃/NOx ratio or increase catalyst volume.`,
      parameterKey: 'nh3_nox_ratio',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    SCR_PARAMETERS,
    params,
    core,
    solveScrCore,
    {
      catalyst_volume: {
        physical: () =>
          `Space velocity SV = ${core.spaceVelocityHr.toFixed(0)} hr⁻¹; NH₃ slip = ${core.nh3SlipPpm.toFixed(1)} ppm.`,
        explanation:
          'More catalyst volume lowers space velocity (longer contact time), allowing higher kinetic NOx conversion without excess NH₃ slip.',
      },
      gas_temperature: {
        physical: () =>
          `Catalyst thermal activity = ${(core.activityFactor * 100).toFixed(0)}% at ${T} °C.`,
        explanation:
          'Vanadia-titania catalysts peak between 320–390 °C; too cold causes ABS salt deposition and sluggish kinetics, too hot oxidizes NH₃ back to NO.',
      },
      nh3_nox_ratio: {
        physical: () =>
          `NH₃ feed = ${core.nh3FeedKgHr.toFixed(2)} kg/hr with ${core.nh3SlipPpm.toFixed(1)} ppm unreacted NH₃ slip.`,
        explanation:
          'NOx conversion is bounded by stoichiometric NH₃ supply (α), but pushing α near or above 1.0 exponentially increases downstream ammonia slip.',
      },
    }
  );

  return {
    deviceId: 'scr',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (First-Order Catalytic Kinetics) + Level 2 (Illustrative 3D Honeycomb)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(1)),
    outletUnit: 'ppm',
    inletConcentration: inletNox,
    removalRateKgHr: Number(removalRateKgHr.toFixed(2)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: 0,
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'NH₃ Slip',
      value: Number(core.nh3SlipPpm.toFixed(1)),
      unit: 'ppm',
      description: 'Unreacted ammonia exiting the SCR catalyst (< 5–10 ppm target).',
    },
    secondaryMetric: {
      label: 'Space Velocity',
      value: Math.round(core.spaceVelocityHr),
      unit: 'hr⁻¹',
    },
    intermediateValues: {
      space_vel: { label: 'Space Velocity (SV)', value: Math.round(core.spaceVelocityHr), unit: 'hr⁻¹' },
      face_vel: { label: 'Face Velocity', value: Number(core.faceVelocityMs.toFixed(2)), unit: 'm/s' },
      activity: { label: 'Catalyst Activity Factor', value: Number((core.activityFactor * 100).toFixed(0)), unit: '%' },
      nh3_feed: { label: 'NH₃ Injection Rate', value: Number(core.nh3FeedKgHr.toFixed(2)), unit: 'kg/hr' },
      nh3_slip: { label: 'Ammonia Slip', value: Number(core.nh3SlipPpm.toFixed(2)), unit: 'ppm' },
    },
    performanceCurve: {
      title: 'NOx Conversion Efficiency vs Catalyst Temperature',
      xLabel: 'Reactor Temperature (°C)',
      yLabel: 'NOx Conversion (%)',
      points,
    },
    warnings,
    compliance: evaluateGasCompliance(core.outletConc, 'ppm', targetNox, [
      { name: 'US EPA / Modern Gas Turbine', limit: 25 },
      { name: 'EU IED Industrial Boiler', limit: 75 },
    ]),
    parameterEffects,
  };
}
