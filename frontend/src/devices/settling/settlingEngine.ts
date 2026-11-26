import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  clamp,
  evaluateParticulateCompliance,
  getAirProperties,
  num,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { SETTLING_PARAMETERS } from './settlingParameters';

function solveSettlingCore(p: ParameterValues): CoreOutputs & {
  gasVelocityMs: number;
  residenceTimeS: number;
  terminalVelocityMs: number;
  dMin100Um: number;
  traySpacingM: number;
  normalFactor: number;
} {
  const L = Math.max(0.5, num(p, 'chamber_length', 6.0));
  const W = Math.max(0.5, num(p, 'chamber_width', 2.4));
  const H = Math.max(0.5, num(p, 'chamber_height', 2.2));
  const nTrays = Math.max(1, Math.round(num(p, 'num_trays', 2)));
  const Q = Math.max(0.1, num(p, 'gas_flow_rate', 4.5));
  const T = num(p, 'gas_temperature', 120);
  const inletPm = Math.max(10, num(p, 'inlet_pm', 6000));
  const dpUm = Math.max(1, num(p, 'particle_diameter', 65));
  const rhoP = Math.max(200, num(p, 'particle_density', 2200));

  const air = getAirProperties(T);
  const crossArea = W * H;
  const gasVelocityMs = Q / crossArea;
  const residenceTimeS = L / gasVelocityMs;
  const traySpacingM = H / nTrays;

  const dpM = dpUm * 1e-6;
  const g = 9.81;
  const deltaRho = Math.max(50, rhoP - air.density);
  const terminalVelocityMs = (g * dpM * dpM * deltaRho) / (18 * air.viscosity);

  // Minimum particle size 100% settled in laminar plug flow: v_t = traySpacing / residenceTime
  const vtReq = traySpacingM / residenceTimeS;
  const dMin100Um = Math.sqrt((18 * air.viscosity * vtReq) / (g * deltaRho)) * 1e6;

  // Well-mixed turbulent correction (1 - exp(-v_t * L / (traySpacing * v_gas))) blended with plug flow
  const settleNumber = (terminalVelocityMs * residenceTimeS) / traySpacingM;
  const reentrainmentPenalty = gasVelocityMs > 3.0 ? Math.max(0.6, 1 - 0.15 * (gasVelocityMs - 3.0)) : 1.0;
  const efficiency = clamp((1 - Math.exp(-1.35 * settleNumber)) * reentrainmentPenalty * 100, 1, 99.5);

  // Very low pressure drop (expansion + contraction + tray drag)
  const pressureDropPa = 25 + 0.5 * air.density * gasVelocityMs * gasVelocityMs * (1.8 + 0.35 * nTrays);
  const energyKw = calculateFanPowerKw(Q, pressureDropPa);
  const outletConc = inletPm * (1 - efficiency / 100);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: residenceTimeS,
    specificLabel: 'Residence Time',
    specificUnit: 's',
    gasVelocityMs,
    residenceTimeS,
    terminalVelocityMs,
    dMin100Um,
    traySpacingM,
    normalFactor: air.normalFactor,
  };
}

export function simulateSettling(params: ParameterValues): SimulationResult {
  const core = solveSettlingCore(params);
  const L = num(params, 'chamber_length', 6.0);
  const W = num(params, 'chamber_width', 2.4);
  const H = num(params, 'chamber_height', 2.2);
  const Q = num(params, 'gas_flow_rate', 4.5);
  const T = num(params, 'gas_temperature', 120);
  const inletPm = num(params, 'inlet_pm', 6000);
  const rhoP = num(params, 'particle_density', 2200);
  const targetPm = num(params, 'target_outlet_pm', 1000);

  const air = getAirProperties(T);
  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletPm * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);
  const costs = calculateOperatingCost({ energyKw: core.energyKw, consumableCostUsdHr: 0.25 });
  const capitalCostEstimateUsd = Math.round(7500 + L * W * H * 650);

  const sizes = [5, 10, 20, 30, 45, 65, 85, 110, 150];
  const points = sizes.map((d) => {
    const dm = d * 1e-6;
    const vt = (9.81 * dm * dm * (rhoP - air.density)) / (18 * air.viscosity);
    const n = (vt * core.residenceTimeS) / core.traySpacingM;
    return { x: d, y: Number(clamp((1 - Math.exp(-1.35 * n)) * 100, 0, 99.8).toFixed(2)), label: `${d} µm` };
  });

  const warnings: ValidationWarning[] = [];
  if (core.gasVelocityMs > 3.0) {
    warnings.push({
      severity: 'error',
      code: 'SETTLING_REENTRAINMENT',
      message: `Horizontal gas velocity (${core.gasVelocityMs.toFixed(2)} m/s) exceeds 3.0 m/s; settled dust will be picked back up from trays.`,
      parameterKey: 'gas_flow_rate',
    });
  }
  if (num(params, 'particle_diameter', 65) < 25) {
    warnings.push({
      severity: 'warning',
      code: 'SETTLING_TOO_FINE',
      message: `Gravity settling chambers are inefficient for particles < 25 µm; pair with a cyclone or baghouse.`,
      parameterKey: 'particle_diameter',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    SETTLING_PARAMETERS,
    params,
    core,
    solveSettlingCore,
    {
      chamber_length: {
        physical: () => `Length extends gas residence time to ${core.residenceTimeS.toFixed(2)} s.`,
        explanation: 'Longer chambers give particles more time to descend vertically across the tray gap.',
      },
      num_trays: {
        physical: () => `Vertical fall distance per channel is reduced to ${core.traySpacingM.toFixed(2)} m.`,
        explanation: 'Howard horizontal trays split the chamber height H into N channels, cutting required settling distance by 1/N.',
      },
      gas_flow_rate: {
        physical: () => `Horizontal velocity is ${core.gasVelocityMs.toFixed(2)} m/s; residence time is ${core.residenceTimeS.toFixed(2)} s.`,
        explanation: 'Higher volumetric flow increases horizontal speed, reducing settling time and risking dust pickup above 3 m/s.',
      },
    }
  );

  return {
    deviceId: 'settling',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Stokes Gravity Settling) + Level 2 (Illustrative 3D Trajectories)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(1)),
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
      label: 'Residence Time',
      value: Number(core.residenceTimeS.toFixed(2)),
      unit: 's',
      description: 'Average gas transit time across the settling zone.',
    },
    secondaryMetric: {
      label: 'Gas Velocity',
      value: Number(core.gasVelocityMs.toFixed(2)),
      unit: 'm/s',
    },
    intermediateValues: {
      horizontal_vel: { label: 'Horizontal Velocity', value: Number(core.gasVelocityMs.toFixed(2)), unit: 'm/s' },
      terminal_vel: { label: 'Stokes Settling Vel (v_t)', value: Number((core.terminalVelocityMs * 100).toFixed(2)), unit: 'cm/s' },
      tray_gap: { label: 'Effective Fall Height', value: Number(core.traySpacingM.toFixed(2)), unit: 'm' },
      d_min_100: { label: 'Nominal 100%-Cut Dia', value: Number(core.dMin100Um.toFixed(1)), unit: 'µm' },
    },
    performanceCurve: {
      title: 'Gravity Settling Grade Efficiency Curve',
      xLabel: 'Particle Diameter (µm)',
      yLabel: 'Collection Efficiency (%)',
      points,
    },
    warnings,
    compliance: evaluateParticulateCompliance(core.outletConc, targetPm),
    parameterEffects,
  };
}
