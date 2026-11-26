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
import { ESP_PARAMETERS } from './espParameters';

function solveEspCore(p: ParameterValues): CoreOutputs & {
  collectionArea: number;
  sca: number;
  eFieldKvCm: number;
  wEff: number;
  gasVelocityMs: number;
  residenceTimeS: number;
  coronaPowerKw: number;
  fanPowerKw: number;
  numLanes: number;
  normalFactor: number;
} {
  const H = Math.max(0.5, num(p, 'plate_height', 4.5));
  const L = Math.max(0.5, num(p, 'plate_length', 5.0));
  const Np = Math.max(2, Math.round(num(p, 'num_plates', 10)));
  const s = Math.max(0.1, num(p, 'plate_spacing', 0.3));
  const V = Math.max(10, num(p, 'applied_voltage', 50)); // kV
  const w0 = Math.max(0.005, num(p, 'migration_velocity', 0.08));
  const Q = Math.max(0.2, num(p, 'gas_flow_rate', 12.0));
  const T = num(p, 'gas_temperature', 160);
  const inletPm = Math.max(10, num(p, 'inlet_pm', 6000));
  const kExp = clamp(num(p, 'deutsch_exponent', 1.0), 0.35, 1.0);

  const air = getAirProperties(T);
  const numLanes = Np - 1;
  const collectionArea = 2 * numLanes * H * L; // m2
  const sca = collectionArea / Q; // s/m == m2/(m3/s)

  // Cross-sectional flow area through lanes
  const flowArea = numLanes * s * H;
  const gasVelocityMs = Q / flowArea;
  const residenceTimeS = L / gasVelocityMs;

  // Wire-to-plate half spacing in cm
  const halfSpacingCm = (s / 2) * 100;
  const eFieldKvCm = V / halfSpacingCm;

  // Effective migration velocity scales ~ (E / E_ref)^1.4 relative to 50 kV @ 0.3m (3.333 kV/cm)
  const eRef = 50 / 15;
  const fieldFactor = Math.pow(clamp(eFieldKvCm / eRef, 0.3, 2.2), 1.35);
  const wEff = w0 * fieldFactor;

  // Deutsch-Anderson (or modified Matts-Ohnfeldt)
  const exponent = Math.pow(wEff * sca, kExp);
  const efficiency = clamp((1 - Math.exp(-exponent)) * 100, 1, 99.98);

  // Very low pressure drop for ESP (inlet/outlet diffusers + internals)
  const pressureDropPa = 120 + 0.5 * air.density * gasVelocityMs * gasVelocityMs * 18;
  const fanPowerKw = calculateFanPowerKw(Q, pressureDropPa);

  // Corona current density ~ 0.15 mA/m2 at 50kV, rising exponentially past onset
  const currentDensityMaM2 = Math.max(0.02, 0.16 * Math.pow(eFieldKvCm / eRef, 2.1));
  const totalCurrentAmps = (currentDensityMaM2 * collectionArea) / 1000;
  const coronaPowerKw = (V * totalCurrentAmps) / 0.88; // incl. T/R efficiency

  const energyKw = fanPowerKw + coronaPowerKw;
  const outletConc = inletPm * (1 - efficiency / 100);

  return {
    efficiency,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: sca,
    specificLabel: 'SCA',
    specificUnit: 's/m',
    collectionArea,
    sca,
    eFieldKvCm,
    wEff,
    gasVelocityMs,
    residenceTimeS,
    coronaPowerKw,
    fanPowerKw,
    numLanes,
    normalFactor: air.normalFactor,
  };
}

export function simulateEsp(params: ParameterValues): SimulationResult {
  const core = solveEspCore(params);
  const Q = num(params, 'gas_flow_rate', 12.0);
  const inletPm = num(params, 'inlet_pm', 6000);
  const kExp = num(params, 'deutsch_exponent', 1.0);
  const targetPm = num(params, 'target_outlet_pm', 30);

  const normalFlowNm3s = Q * core.normalFactor;
  const removalRateKgHr = (inletPm * 1e-6) * normalFlowNm3s * 3600 * (core.efficiency / 100);

  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: 0,
    consumableCostUsdHr: 1.1, // rappers, T/R maintenance
  });

  const capitalCostEstimateUsd = Math.round(45000 + core.collectionArea * 185);

  // Efficiency vs Specific Collection Area curve
  const scaPoints = [10, 20, 30, 40, 50, 60, 80, 100, 120];
  const points = scaPoints.map((sVal) => ({
    x: sVal,
    y: Number((clamp((1 - Math.exp(-Math.pow(core.wEff * sVal, kExp))) * 100, 0, 99.99)).toFixed(2)),
    label: `SCA=${sVal}`,
  }));

  const warnings: ValidationWarning[] = [];
  if (core.eFieldKvCm > 4.8) {
    warnings.push({
      severity: 'error',
      code: 'ESP_SPARKOVER_RISK',
      message: `Electric field strength (${core.eFieldKvCm.toFixed(2)} kV/cm) exceeds 4.8 kV/cm; severe arcing / sparkover likely. Lower voltage or increase plate spacing.`,
      parameterKey: 'applied_voltage',
    });
  } else if (core.eFieldKvCm < 1.8) {
    warnings.push({
      severity: 'warning',
      code: 'ESP_WEAK_CORONA',
      message: `Electric field (${core.eFieldKvCm.toFixed(2)} kV/cm) is below corona onset (~1.8 kV/cm); particle charging will be poor.`,
      parameterKey: 'applied_voltage',
    });
  }
  if (core.gasVelocityMs > 1.8) {
    warnings.push({
      severity: 'warning',
      code: 'ESP_REENTRAINMENT',
      message: `Lane gas velocity (${core.gasVelocityMs.toFixed(2)} m/s) exceeds 1.8 m/s, causing rapping re-entrainment losses.`,
      parameterKey: 'gas_flow_rate',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    ESP_PARAMETERS,
    params,
    core,
    solveEspCore,
    {
      plate_height: {
        physical: () =>
          `Total collection area A = ${core.collectionArea.toFixed(1)} m², SCA = ${core.sca.toFixed(1)} s/m, lane velocity = ${core.gasVelocityMs.toFixed(2)} m/s.`,
        explanation:
          'Taller plates increase both collection area A in the Deutsch-Anderson exponent and lane cross-section, boosting efficiency and lowering gas velocity.',
      },
      plate_length: {
        physical: () =>
          `Plate length gives ${core.residenceTimeS.toFixed(2)} s treatment residence time and ${core.collectionArea.toFixed(1)} m² area.`,
        explanation:
          'Longer plates extend particle residence time inside the electrostatic field without altering lane velocity, improving capture exponentially.',
      },
      num_plates: {
        physical: () =>
          `${core.numLanes} gas lanes provide A = ${core.collectionArea.toFixed(1)} m² and SCA = ${core.sca.toFixed(1)} m²/(m³/s).`,
        explanation:
          'Adding parallel plates multiplies active collection surface area and decreases lane velocity, raising Deutsch-Anderson efficiency.',
        indicators: () => [
          { label: 'Collection Area A', value: core.collectionArea.toFixed(1), unit: 'm²' },
          { label: 'Specific Area (SCA)', value: core.sca.toFixed(1), unit: 's/m' },
          { label: 'Lane Velocity', value: core.gasVelocityMs.toFixed(2), unit: 'm/s' },
        ],
      },
      applied_voltage: {
        physical: (val) =>
          `${val} kV generates E = ${core.eFieldKvCm.toFixed(2)} kV/cm, raising effective migration velocity to ${core.wEff.toFixed(3)} m/s and corona power to ${core.coronaPowerKw.toFixed(1)} kW.`,
        explanation:
          'Higher DC voltage increases field charging and drift velocity (w_eff ∝ E^1.35), strongly boosting Deutsch-Anderson efficiency until dielectric breakdown.',
        warning: () =>
          core.eFieldKvCm > 4.8
            ? `Field ${core.eFieldKvCm.toFixed(2)} kV/cm exceeds sparkover threshold!`
            : null,
      },
      migration_velocity: {
        physical: () =>
          `Effective migration velocity w_eff = ${core.wEff.toFixed(3)} m/s drives exp(-w·A/Q).`,
        explanation:
          'Directly sets particle drift speed toward grounded plates; low-resistivity or conditioned fly ash exhibits higher w and dramatically lower outlet PM.',
      },
      gas_flow_rate: {
        physical: () =>
          `Flow reduces SCA to ${core.sca.toFixed(1)} s/m and raises lane velocity to ${core.gasVelocityMs.toFixed(2)} m/s.`,
        explanation:
          'In the Deutsch-Anderson equation η = 1 - exp(-wA/Q), raising Q shrinks the dimensionless exponent wA/Q, reducing efficiency exponentially.',
      },
    }
  );

  return {
    deviceId: 'esp',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Deutsch-Anderson Model) + Level 2 (Illustrative 3D Corona Drift)',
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
      label: 'Specific Collection Area (SCA)',
      value: Number(core.sca.toFixed(1)),
      unit: 'm²/(m³/s)',
      description: 'Total plate collection area divided by volumetric gas flow.',
    },
    secondaryMetric: {
      label: 'E-Field Strength',
      value: Number(core.eFieldKvCm.toFixed(2)),
      unit: 'kV/cm',
    },
    intermediateValues: {
      collection_area: { label: 'Total Plate Area (A)', value: Number(core.collectionArea.toFixed(1)), unit: 'm²' },
      sca: { label: 'Specific Collection Area', value: Number(core.sca.toFixed(1)), unit: 's/m' },
      e_field: { label: 'Electric Field (E)', value: Number(core.eFieldKvCm.toFixed(2)), unit: 'kV/cm' },
      w_eff: { label: 'Effective Migration Vel (w)', value: Number(core.wEff.toFixed(4)), unit: 'm/s' },
      lane_velocity: { label: 'Lane Gas Velocity', value: Number(core.gasVelocityMs.toFixed(2)), unit: 'm/s' },
      residence_time: { label: 'Treatment Time', value: Number(core.residenceTimeS.toFixed(2)), unit: 's' },
      corona_power: { label: 'T/R Corona Power', value: Number(core.coronaPowerKw.toFixed(2)), unit: 'kW' },
      fan_power: { label: 'Draft Fan Power', value: Number(core.fanPowerKw.toFixed(2)), unit: 'kW' },
    },
    performanceCurve: {
      title: 'Deutsch-Anderson Efficiency vs SCA',
      xLabel: 'Specific Collection Area — SCA (m² / (m³/s))',
      yLabel: 'Collection Efficiency (%)',
      xLog: false,
      points,
    },
    warnings,
    compliance: evaluateParticulateCompliance(core.outletConc, targetPm),
    parameterEffects,
  };
}
