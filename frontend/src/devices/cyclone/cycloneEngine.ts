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
import { CYCLONE_PARAMETERS } from './cycloneParameters';

function solveCycloneCore(p: ParameterValues): CoreOutputs & {
  d50Um: number;
  inletVelocity: number;
  axialVelocity: number;
  barrelArea: number;
  inletArea: number;
  turnsNe: number;
  velocityHeads: number;
  monoEfficiency: number;
  saltationVelocity: number;
  gasDensity: number;
  gasViscosity: number;
  normalFactor: number;
} {
  const D = Math.max(0.1, num(p, 'body_diameter', 0.6));
  const h = Math.max(0.1, num(p, 'body_height', 1.2));
  const Hc = Math.max(0.1, num(p, 'cone_height', 1.5));
  const b = Math.max(0.02, num(p, 'inlet_width', 0.15));
  const a = Math.max(0.05, num(p, 'inlet_height', 0.3));
  const De = Math.max(0.05, num(p, 'outlet_diameter', 0.25));
  const Q = Math.max(0.05, num(p, 'gas_flow_rate', 2.0));
  const T = num(p, 'gas_temperature', 150);
  const inletPm = Math.max(1, num(p, 'inlet_pm', 5000));
  const dpUm = Math.max(0.1, num(p, 'particle_diameter', 10));
  const rhoP = Math.max(100, num(p, 'particle_density', 1800));
  const sigmaG = clamp(num(p, 'psd_spread', 1.8), 1.0, 3.5);

  const air = getAirProperties(T);
  const inletArea = a * b;
  const barrelArea = (Math.PI * D * D) / 4;
  const inletVelocity = Q / inletArea;
  const axialVelocity = Q / barrelArea;

  // Lapple number of effective turns
  const turnsNe = (1 / a) * (h + Hc / 2);

  // Lapple cut diameter with Barth/Iozia-Leith diameter swirl adjustment
  // Equals exact Lapple d50 when b = 0.25*D; accounts for reduced centrifugal acceleration when D widens independently
  const deltaRho = Math.max(50, rhoP - air.density);
  const swirlDiaFactor = Math.pow(Math.max(0.4, D / (4 * b)), 0.45);
  const d50M =
    Math.sqrt((9 * air.viscosity * b) / (2 * Math.PI * turnsNe * inletVelocity * deltaRho)) *
    swirlDiaFactor;
  const d50Um = d50M * 1e6;

  // Monodisperse Lapple efficiency at median particle diameter
  const monoEfficiency = 1 / (1 + Math.pow(d50Um / dpUm, 2));

  // Integrate over log-normal PSD using 21-point Gauss-like quadrature in ln(d)
  let overallEfficiencyFrac = monoEfficiency;
  if (sigmaG > 1.02) {
    const lnSigma = Math.log(sigmaG);
    const steps = 25;
    let sumW = 0;
    let sumEta = 0;
    for (let i = 0; i < steps; i++) {
      const z = -2.8 + (5.6 * i) / (steps - 1); // +/- 2.8 sigma
      const w = Math.exp(-0.5 * z * z);
      const dSample = dpUm * Math.exp(z * lnSigma);
      const etaSample = 1 / (1 + Math.pow(d50Um / Math.max(0.05, dSample), 2));
      sumW += w;
      sumEta += w * etaSample;
    }
    overallEfficiencyFrac = sumEta / sumW;
  }

  // Account for re-entrainment penalty if inlet velocity exceeds saltation threshold
  // Kalen & Zenz simplified saltation velocity estimate
  const g = 9.81;
  const wEq = Math.pow((4 * g * air.viscosity * deltaRho) / (3 * air.density * air.density), 1 / 3);
  const bRatio = b / D;
  const saltationVelocity =
    4.913 * wEq * Math.pow(bRatio, 0.4) * Math.pow(1 - bRatio, -0.333) * Math.pow(D, 0.067) * 6.5;

  let reentrainmentFactor = 1.0;
  if (inletVelocity > Math.max(28, saltationVelocity * 1.25)) {
    const excess = (inletVelocity - Math.max(28, saltationVelocity * 1.25)) / 20;
    reentrainmentFactor = Math.max(0.75, 1 - 0.12 * excess);
  }

  const efficiencyPct = clamp(overallEfficiencyFrac * reentrainmentFactor * 100, 0.1, 99.9);

  // Shepherd & Lapple pressure drop
  const K = 16;
  const velocityHeads = (K * a * b) / (De * De);
  const pressureDropPa = 0.5 * air.density * inletVelocity * inletVelocity * velocityHeads;

  const energyKw = calculateFanPowerKw(Q, pressureDropPa);
  const outletConc = inletPm * (1 - efficiencyPct / 100);

  return {
    efficiency: efficiencyPct,
    pressureDropPa,
    energyKw,
    outletConc,
    specificValue: d50Um,
    specificLabel: 'Cut Dia (d50)',
    specificUnit: 'µm',
    d50Um,
    inletVelocity,
    axialVelocity,
    barrelArea,
    inletArea,
    turnsNe,
    velocityHeads,
    monoEfficiency: monoEfficiency * 100,
    saltationVelocity,
    gasDensity: air.density,
    gasViscosity: air.viscosity,
    normalFactor: air.normalFactor,
  };
}

export function simulateCyclone(params: ParameterValues): SimulationResult {
  const core = solveCycloneCore(params);
  const D = num(params, 'body_diameter', 0.6);
  const h = num(params, 'body_height', 1.2);
  const Hc = num(params, 'cone_height', 1.5);
  const b = num(params, 'inlet_width', 0.15);
  const a = num(params, 'inlet_height', 0.3);
  const De = num(params, 'outlet_diameter', 0.25);
  const Q = num(params, 'gas_flow_rate', 2.0);
  const T = num(params, 'gas_temperature', 150);
  const inletPm = num(params, 'inlet_pm', 5000);
  const shellMat = str(params, 'shell_material', 'carbon_steel');
  const maxDp = num(params, 'max_pressure_drop_limit', 1800);
  const targetPm = num(params, 'target_outlet_pm', 250);

  // Normal flow rate Nm3/s -> mass removal kg/hr
  const normalFlowNm3s = Q * core.normalFactor;
  const inletMassKgHr = (inletPm * 1e-6) * normalFlowNm3s * 3600;
  const removalRateKgHr = inletMassKgHr * (core.efficiency / 100);

  const costs = calculateOperatingCost({
    energyKw: core.energyKw,
    waterM3Hr: 0,
    consumableCostUsdHr: 0.45, // rotary airlock & maintenance
  });

  // Approximate capital cost scaled by surface area & alloy
  const surfaceAreaM2 =
    Math.PI * D * h + Math.PI * (D / 2) * Math.sqrt((D / 2) ** 2 + Hc ** 2) + Math.PI * De * (a + 0.3);
  const matFactor = shellMat === 'ss316' ? 1.85 : shellMat === 'refractory' ? 2.1 : 1.0;
  const capitalCostEstimateUsd = Math.round((4800 + surfaceAreaM2 * 1350) * matFactor);

  // Grade efficiency curve (0.5 to 50 um)
  const curveSizes = [0.5, 1, 2, 3, 5, 7.5, 10, 15, 20, 30, 40, 50];
  const points = curveSizes.map((d) => ({
    x: d,
    y: Number(((1 / (1 + Math.pow(core.d50Um / d, 2))) * 100).toFixed(2)),
    label: `${d} µm`,
  }));

  // Warnings & constraint checks
  const warnings: ValidationWarning[] = [];
  if (De >= D * 0.8) {
    warnings.push({
      severity: 'error',
      code: 'CYCLONE_DE_TOO_LARGE',
      message: `Vortex finder diameter (${De.toFixed(2)} m) is too close to body diameter (${D.toFixed(2)} m), causing severe short-circuiting.`,
      parameterKey: 'outlet_diameter',
    });
  }
  if (b >= (D - De) / 2) {
    warnings.push({
      severity: 'warning',
      code: 'CYCLONE_ANNULUS_INTERFERENCE',
      message: `Inlet width b (${b.toFixed(2)} m) exceeds radial annulus width (D - De)/2 = ${((D - De) / 2).toFixed(2)} m, increasing inlet-to-finder bypass.`,
      parameterKey: 'inlet_width',
    });
  }
  if (core.inletVelocity < 10) {
    warnings.push({
      severity: 'warning',
      code: 'LOW_INLET_VELOCITY',
      message: `Inlet velocity (${core.inletVelocity.toFixed(1)} m/s) is below 10 m/s; centrifugal force is weak and dust may settle in the duct.`,
      parameterKey: 'gas_flow_rate',
    });
  } else if (core.inletVelocity > 30) {
    warnings.push({
      severity: 'error',
      code: 'HIGH_INLET_VELOCITY',
      message: `Inlet velocity (${core.inletVelocity.toFixed(1)} m/s) exceeds 30 m/s; expect high wall erosion, excessive ΔP, and particle re-entrainment.`,
      parameterKey: 'inlet_width',
    });
  }
  if (core.pressureDropPa > maxDp) {
    warnings.push({
      severity: 'warning',
      code: 'EXCEEDS_MAX_DP',
      message: `Calculated pressure drop (${core.pressureDropPa.toFixed(0)} Pa) exceeds design limit (${maxDp} Pa).`,
      parameterKey: 'max_pressure_drop_limit',
    });
  }
  if (shellMat === 'carbon_steel' && T > 400) {
    warnings.push({
      severity: 'error',
      code: 'TEMP_LIMIT_CARBON_STEEL',
      message: `Gas temperature (${T} °C) exceeds carbon steel limit (400 °C). Switch to SS316 or refractory lining.`,
      parameterKey: 'gas_temperature',
    });
  }

  const parameterEffects = buildDynamicParameterEffects(
    CYCLONE_PARAMETERS,
    params,
    core,
    solveCycloneCore,
    {
      body_diameter: {
        physical: (val) =>
          `At D = ${Number(val).toFixed(2)} m, barrel cross-sectional area is ${core.barrelArea.toFixed(3)} m² and average axial velocity is ${core.axialVelocity.toFixed(2)} m/s.`,
        explanation:
          'Larger body diameter expands the barrel cross-section and reduces tangential angular acceleration, shifting cut diameter d50 upward unless flow rate or inlet velocity compensates.',
        warning: () =>
          D < 0.25
            ? 'Very small cyclone diameter increases plugging risk at high dust loadings.'
            : D > 2.2
              ? 'Very large single cyclone (>2.2 m) suffers reduced centrifugal acceleration; consider multi-cyclone bank.'
              : null,
        indicators: () => [
          { label: 'Cross-sectional Area', value: core.barrelArea.toFixed(3), unit: 'm²' },
          { label: 'Avg Axial Velocity', value: core.axialVelocity.toFixed(2), unit: 'm/s' },
          { label: 'Cut Diameter d50', value: core.d50Um.toFixed(2), unit: 'µm' },
        ],
      },
      body_height: {
        physical: (val) =>
          `Cylinder height h = ${Number(val).toFixed(2)} m (${(Number(val) / D).toFixed(2)}·D) gives ${core.turnsNe.toFixed(2)} effective vortex turns.`,
        explanation:
          'Increasing cylinder height increases gas residence time and effective turns N_e in the outer vortex, reducing d50 without raising inlet velocity head loss.',
        warning: (val) =>
          Number(val) < D * 0.8 ? 'Cylinder height < 0.8·D limits vortex development.' : null,
      },
      cone_height: {
        physical: (val) =>
          `Cone height Hc = ${Number(val).toFixed(2)} m (${(Number(val) / D).toFixed(2)}·D) contributes ${(0.5 * Number(val) / a).toFixed(2)} turns to N_e.`,
        explanation:
          'A taller cone narrows the vortex radius gradually, improving fine-particle migration toward the wall and minimizing upward dust re-entrainment from the hopper.',
        warning: (val) =>
          Number(val) < D * 1.2 ? 'Short cone (< 1.2·D) increases risk of hopper dust re-entrainment.' : null,
      },
      inlet_width: {
        physical: (val) =>
          `Inlet width b = ${Number(val).toFixed(2)} m sets inlet area to ${core.inletArea.toFixed(4)} m² and inlet velocity v_i = ${core.inletVelocity.toFixed(2)} m/s.`,
        explanation:
          'Narrowing b both accelerates the tangential inlet jet (v_i ∝ 1/b) and shortens the radial distance particles must travel to hit the outer wall (d50 ∝ √(b/v_i)), strongly boosting efficiency at the expense of ΔP ∝ v_i².',
        warning: () =>
          b >= (D - De) / 2
            ? 'Inlet width encroaches on vortex finder radius; reduce b or De.'
            : null,
        indicators: () => [
          { label: 'Inlet Velocity', value: core.inletVelocity.toFixed(2), unit: 'm/s' },
          { label: 'Inlet Area', value: core.inletArea.toFixed(4), unit: 'm²' },
        ],
      },
      inlet_height: {
        physical: (val) =>
          `Inlet height a = ${Number(val).toFixed(2)} m gives v_i = ${core.inletVelocity.toFixed(2)} m/s and N_e = ${core.turnsNe.toFixed(2)} turns.`,
        explanation:
          'Increasing inlet height lowers inlet velocity (v_i = Q/(a·b)) and lowers N_e, generally reducing ΔP faster than it degrades cut size, whereas compact inlets intensify swirl.',
      },
      outlet_diameter: {
        physical: (val) =>
          `Vortex finder De = ${Number(val).toFixed(2)} m (${(Number(val) / D).toFixed(2)}·D) yields ${core.velocityHeads.toFixed(2)} inlet velocity heads (Hv).`,
        explanation:
          'Shepherd & Lapple ΔP scales inversely with De². Shrinking De sharpens the inner vortex and cuts d50 slightly in practice, while increasing contraction pressure drop sharply.',
        warning: () =>
          De >= D * 0.75 ? 'De ≥ 0.75·D risks direct short-circuiting from inlet to clean outlet.' : null,
      },
      gas_flow_rate: {
        physical: (val) =>
          `At Q = ${Number(val).toFixed(2)} m³/s, inlet velocity is ${core.inletVelocity.toFixed(2)} m/s and fan power is ${core.energyKw.toFixed(2)} kW.`,
        explanation:
          'Higher gas flow increases inlet tangential velocity linearly, boosting centrifugal force (d50 ∝ Q^-0.5) while pressure drop rises quadratically (ΔP ∝ Q²) and fan power rises cubically (P ∝ Q³).',
        warning: () =>
          core.inletVelocity > 28
            ? `Inlet velocity ${core.inletVelocity.toFixed(1)} m/s approaches saltation/re-entrainment regime.`
            : null,
      },
      gas_temperature: {
        physical: (val) =>
          `At ${val} °C, gas density is ${core.gasDensity.toFixed(3)} kg/m³ and dynamic viscosity is ${(core.gasViscosity * 1e5).toFixed(3)}×10⁻⁵ Pa·s.`,
        explanation:
          'Higher gas temperature raises gas viscosity μ (Sutherland law) and lowers gas density ρ_g. Higher μ increases Stokes drag (raising d50, reducing efficiency), while lower ρ_g reduces ΔP proportionally.',
      },
      particle_diameter: {
        physical: (val) =>
          `At median d_p = ${val} µm vs cut size d50 = ${core.d50Um.toFixed(2)} µm, monodisperse capture is ${core.monoEfficiency.toFixed(1)}%.`,
        explanation:
          'Centrifugal force scales with particle mass (d_p³) while drag scales with d_p, so collection efficiency rises sharply once d_p exceeds d50.',
      },
      particle_density: {
        physical: (val) =>
          `Solid density ${val} kg/m³ gives buoyant density difference ${(Number(val) - core.gasDensity).toFixed(1)} kg/m³.`,
        explanation:
          'Denser particles experience greater outward centrifugal inertia relative to gas drag, lowering d50 as 1/√(ρ_p − ρ_g).',
      },
      inlet_pm: {
        physical: (val) =>
          `Inlet loading ${val} mg/Nm³ yields ${core.outletConc.toFixed(1)} mg/Nm³ outlet and ${removalRateKgHr.toFixed(2)} kg/hr dust capture.`,
        explanation:
          'With constant fractional grade efficiency, outlet mass concentration and captured dust mass scale linearly with inlet loading (high dust loading in real plants can slightly aid agglomeration).',
      },
    }
  );

  return {
    deviceId: 'cyclone',
    timestamp: new Date().toISOString(),
    simulationLevel: 'Level 1 (Engineering Correlation) + Level 2 (Illustrative 3D Flow)',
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
      label: 'Cut Diameter (d50)',
      value: Number(core.d50Um.toFixed(2)),
      unit: 'µm',
      description: 'Particle size captured at 50% efficiency (Lapple model).',
    },
    secondaryMetric: {
      label: 'Inlet Velocity',
      value: Number(core.inletVelocity.toFixed(2)),
      unit: 'm/s',
    },
    intermediateValues: {
      inlet_velocity: { label: 'Inlet Velocity (v_i)', value: Number(core.inletVelocity.toFixed(2)), unit: 'm/s' },
      axial_velocity: { label: 'Barrel Axial Velocity', value: Number(core.axialVelocity.toFixed(2)), unit: 'm/s' },
      effective_turns: { label: 'Effective Turns (N_e)', value: Number(core.turnsNe.toFixed(2)), unit: 'turns' },
      velocity_heads: { label: 'Velocity Heads (H_v)', value: Number(core.velocityHeads.toFixed(2)), unit: '-' },
      gas_density: { label: 'Gas Density (ρ_g)', value: Number(core.gasDensity.toFixed(3)), unit: 'kg/m³' },
      gas_viscosity: { label: 'Gas Viscosity (μ)', value: (core.gasViscosity * 1e5).toFixed(3) + 'e-5', unit: 'Pa·s' },
      mono_efficiency: { label: 'Efficiency at Median d_p', value: Number(core.monoEfficiency.toFixed(2)), unit: '%' },
      saltation_vel: { label: 'Est. Saltation Limit', value: Number(core.saltationVelocity.toFixed(1)), unit: 'm/s' },
    },
    performanceCurve: {
      title: 'Fractional Grade Efficiency Curve (Lapple)',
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
