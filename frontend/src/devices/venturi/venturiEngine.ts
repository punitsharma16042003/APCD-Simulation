import { ParameterValues, SimulationResult, ValidationWarning } from '../../types/apcd';
import {
  calculateFanPowerKw,
  calculateOperatingCost,
  calculatePumpPowerKw,
  clamp,
  evaluateParticulateCompliance,
  getAirProperties,
  num,
} from '../../simulation/physicsCommon';
import { buildDynamicParameterEffects, CoreOutputs } from '../../simulation/relationshipHelper';
import { VENTURI_PARAMETERS } from './venturiParameters';

function solveVenturiCore(p: ParameterValues): CoreOutputs & {
  throatVelocity: number;
  throatArea: number;
  waterFlowM3Hr: number;
  dropletDiaUm: number;
  dCutUm: number;
  fanKw: number;
  pumpKw: number;
  normalFactor: number;
} {
  const Dt = Math.max(0.08, num(p, 'throat_diameter', 0.3));
  const Lt = Math.max(0.1, num(p, 'throat_length', 0.6));
  const Q = Math.max(0.2, num(p, 'gas_flow_rate', 4.5));
  const lgLM3 = Math.max(0.2, num(p, 'liquid_gas_ratio', 1.4)); // L/m3
  const pNozzleBar = Math.max(0.5, num(p, 'nozzle_pressure', 2.5));
  const T = num(p, 'gas_temperature', 140);
  const inletPm = Math.max(10, num(p, 'inlet_pm', 4000));
  const dpUm = Math.max(0.15, num(p, 'particle_diameter', 2.5));

  const air = getAirProperties(T);
  const throatArea = (Math.PI * Dt * Dt) / 4;
  const throatVelocity = Q / throatArea;

  const lgRatio = lgLM3 / 1000; // m3 liquid / m3 gas
  const waterFlowM3Hr = Q * lgRatio * 3600;

  // Calvert pressure drop correlation (Pa) with throat length friction factor
  const frictionFactor = 0.85 + 0.08 * (Lt / Dt);
  const pressureDropPa = frictionFactor * 1000 * throatVelocity * throatVelocity * lgRatio;

  // Nukiyama-Tanasawa Sauter mean droplet diameter (um)
  const relVel = Math.max(15, throatVelocity);
  const dropletDiaUm = (585000 / relVel) * Math.sqrt(0.072 / 1000) + 597 * Math.pow(0.001 / Math.sqrt(72), 0.45) * Math.pow(1000 * lgRatio, 1.5);
  const nozzleAdjDropletUm = clamp(dropletDiaUm / Math.pow(pNozzleBar / 2.5, 0.18), 35, 250);

  // Contacting-power cut diameter (um) inversely proportional to throat ΔP^0.55 & L/G
  const dpKpa = pressureDropPa / 1000;
  const dCutUm = clamp(1.9 / Math.pow(Math.max(0.5, dpKpa), 0.52) / Math.pow(lgLM3 / 1.2, 0.2), 0.22, 5.0);

  // Impaction collection efficiency
  const efficiency = clamp((1 - Math.exp(-Math.pow(dpUm / dCutUm, 1.35))) * 100, 15, 99.95);

  const fanKw = calculateFanPowerKw(Q, pressureDropPa);
  const pumpKw = calculatePumpPowerKw(waterFlowM3Hr, pNozzleBar + 0.5);
  const energyKw = fanKw + pumpKw;
  const outletConc = inletPm * (1 - efficiency / 100);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: throatVelocity,
    specificLabel: 'Throat Velocity',
    specificUnit: 'm/s',
    throatVelocity,
    throatArea,
    waterFlowM3Hr,
    dropletDiaUm: nozzleAdjDropletUm,
    dCutUm,
    fanKw,
    pumpKw,
    normalFactor: air.normalFactor,
  };
}

export function simulateVenturi(params: ParameterValues): SimulationResult {
  const core = solveVenturiCore(params);
  const Q = num(params, 'gas_flow_rate', 4.5);
  const inletPm = num(params, 'inlet_pm', 4000);
  const targetPm = num(params, 'target_outlet_pm', 50);

  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletPm * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: core.waterFlowM3Hr * 0.12, // ~12% makeup after recirculation clarifier
    consumableCostUsdHr: 0.9, // slurry treatment & flocculant
  });

  const capitalCostEstimateUsd = Math.round(28000 + Q * 4200);

  const sizes = [0.3, 0.5, 0.8, 1.0, 1.5, 2.0, 3.0, 5.0, 10.0];
  const points = sizes.map((d) => ({
    x: d,
    y: Number((clamp((1 - Math.exp(-Math.pow(d / core.dCutUm, 1.35))) * 100, 0, 99.98)).toFixed(2)),
    label: `${d} µm`,
  }));

  const warnings: ValidationWarning[] = [];
  if (core.throatVelocity < 35) {
    warnings.push({
      severity: 'warning',
      code: 'VENTURI_LOW_THROAT_VEL',
      message: `Throat velocity (${core.throatVelocity.toFixed(1)} m/s) is below 35 m/s; droplet atomization and inertial impaction will be poor.`,
      parameterKey: 'throat_diameter',
    });
  } else if (core.throatVelocity > 125) {
    warnings.push({
      severity: 'error',
      code: 'VENTURI_EXTREME_VEL',
      message: `Throat velocity (${core.throatVelocity.toFixed(1)} m/s) exceeds 125 m/s; causes extreme fan power and throat abrasion.`,
      parameterKey: 'throat_diameter',
    });
  }
  if (core.pressureDropPa > 12000) {
    warnings.push({
      severity: 'warning',
      code: 'VENTURI_HIGH_DP',
      message: `Pressure drop (${(core.pressureDropPa / 1000).toFixed(2)} kPa) requires heavy high-head centrifugal fan (${core.fanKw.toFixed(1)} kW).`,
      parameterKey: 'liquid_gas_ratio',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    VENTURI_PARAMETERS,
    params,
    core,
    solveVenturiCore,
    {
      throat_diameter: {
        physical: () =>
          `Throat area ${core.throatArea.toFixed(3)} m² produces throat velocity v_t = ${core.throatVelocity.toFixed(1)} m/s and cut size ${core.dCutUm.toFixed(2)} µm.`,
        explanation:
          'Shrinking throat diameter accelerates gas as 1/Dt², dramatically intensifying droplet atomization and inertial impaction while ΔP climbs as v_t².',
        indicators: () => [
          { label: 'Throat Velocity', value: core.throatVelocity.toFixed(1), unit: 'm/s' },
          { label: 'Sauter Droplet Dia', value: core.dropletDiaUm.toFixed(0), unit: 'µm' },
          { label: 'Cut Diameter', value: core.dCutUm.toFixed(2), unit: 'µm' },
        ],
      },
      liquid_gas_ratio: {
        physical: () =>
          `Scrubbing recirculation flow = ${core.waterFlowM3Hr.toFixed(2)} m³/hr; pumping power = ${core.pumpKw.toFixed(2)} kW.`,
        explanation:
          'Higher L/G supplies denser droplet targets inside the throat, improving capture at the cost of higher ΔP (momentum drag) and slurry pumping power.',
      },
      gas_flow_rate: {
        physical: () =>
          `Higher flow raises throat velocity to ${core.throatVelocity.toFixed(1)} m/s and fan power to ${core.fanKw.toFixed(1)} kW.`,
        explanation:
          'At fixed throat diameter, increasing gas flow raises v_t linearly and ΔP quadratically, improving fine particle collection.',
      },
    }
  );

  return {
    deviceId: 'venturi',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Calvert Contacting-Power Model) + Level 2 (Illustrative 3D Spray)',
    collectionEfficiency: Number(core.efficiency.toFixed(2)),
    outletConcentration: Number(core.outletConc.toFixed(1)),
    outletUnit: 'mg/Nm³',
    inletConcentration: inletPm,
    removalRateKgHr: Number(removalRateKgHr.toFixed(3)),
    pressureDropPa: Number(core.pressureDropPa.toFixed(1)),
    energyConsumptionKw: Number(core.energyKw.toFixed(2)),
    waterConsumptionM3Hr: Number(core.waterFlowM3Hr.toFixed(2)),
    operatingCostUsdHr: Number(costs.hourly.toFixed(2)),
    annualOperatingCostUsdYr: Number(costs.annual.toFixed(0)),
    capitalCostEstimateUsd,
    specificMetric: {
      label: 'Throat Velocity',
      value: Number(core.throatVelocity.toFixed(1)),
      unit: 'm/s',
      description: 'Gas velocity at the Venturi constriction governing droplet atomization.',
    },
    secondaryMetric: {
      label: 'Cut Size (d50)',
      value: Number(core.dCutUm.toFixed(2)),
      unit: 'µm',
    },
    intermediateValues: {
      throat_vel: { label: 'Throat Gas Velocity', value: Number(core.throatVelocity.toFixed(1)), unit: 'm/s' },
      water_recirc: { label: 'Liquid Recirculation Flow', value: Number(core.waterFlowM3Hr.toFixed(2)), unit: 'm³/hr' },
      droplet_dia: { label: 'Mean Droplet Size', value: Number(core.dropletDiaUm.toFixed(0)), unit: 'µm' },
      cut_dia: { label: 'Effective Cut Size', value: Number(core.dCutUm.toFixed(2)), unit: 'µm' },
      fan_power: { label: 'ID Fan Power', value: Number(core.fanKw.toFixed(2)), unit: 'kW' },
      pump_power: { label: 'Slurry Pump Power', value: Number(core.pumpKw.toFixed(2)), unit: 'kW' },
    },
    performanceCurve: {
      title: 'Venturi Grade Efficiency vs Particle Diameter',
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
