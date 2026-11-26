import { DEVICE_REGISTRY } from '../devices/registry';
import {
  DeviceId,
  ParameterSpec,
  ParameterValues,
  SensitivityPoint,
  SensitivitySeries,
  SimulationResult,
} from '../types/apcd';
import { clamp } from './physicsCommon';

export function runSimulation(deviceId: DeviceId, params: ParameterValues): SimulationResult {
  const def = DEVICE_REGISTRY[deviceId];
  return def.simulate(params);
}

/**
 * Automated Parameter Sensitivity Analysis:
 * Sweeps each numeric geometrical/operating/pollutant parameter across its valid range
 * while holding other parameters at the active design point.
 */
export function runSensitivityAnalysis(
  deviceId: DeviceId,
  baseParams: ParameterValues,
  numSteps = 13
): SensitivitySeries[] {
  const def = DEVICE_REGISTRY[deviceId];
  const sweepable = def.parameters.filter(
    (p) =>
      p.type === 'number' &&
      p.min !== undefined &&
      p.max !== undefined &&
      p.group !== 'constraints'
  );

  const seriesList: SensitivitySeries[] = [];

  for (const spec of sweepable) {
    const minV = spec.min!;
    const maxV = spec.max!;
    const baselineVal = Number(baseParams[spec.key] ?? spec.defaultValue);
    const points: SensitivityPoint[] = [];

    let minEff = Infinity;
    let maxEff = -Infinity;

    for (let i = 0; i < numSteps; i++) {
      const val = minV + ((maxV - minV) * i) / (numSteps - 1);
      const res = def.simulate({ ...baseParams, [spec.key]: val });
      minEff = Math.min(minEff, res.collectionEfficiency);
      maxEff = Math.max(maxEff, res.collectionEfficiency);
      points.push({
        inputValue: Number(val.toFixed(3)),
        efficiency: res.collectionEfficiency,
        pressureDropPa: res.pressureDropPa,
        energyKw: res.energyConsumptionKw,
        outletConc: res.outletConcentration,
      });
    }

    seriesList.push({
      parameterKey: spec.key,
      parameterLabel: spec.label,
      unit: spec.unit,
      baselineValue: baselineVal,
      efficiencySwing: Number((maxEff - minEff).toFixed(2)),
      points,
    });
  }

  return seriesList.sort((a, b) => b.efficiencySwing - a.efficiencySwing);
}

export interface OptimizationConstraints {
  minEfficiencyPct: number;
  maxPressureDropPa: number;
  maxOutletConc: number;
  objective: 'min_cost' | 'max_efficiency' | 'min_energy';
}

export interface OptimizationOutcome {
  feasible: boolean;
  optimizedParams: ParameterValues;
  baselineResult: SimulationResult;
  optimizedResult: SimulationResult;
  iterations: number;
  notes: string;
}

/**
 * Constraint-aware Coordinate Descent + Multi-start Search over Geometrical & Operating levers
 * (holding pollutant & fixed process gas flow constant unless user overrides).
 */
export function optimizeDeviceDesign(
  deviceId: DeviceId,
  baseParams: ParameterValues,
  constraints: OptimizationConstraints
): OptimizationOutcome {
  const def = DEVICE_REGISTRY[deviceId];
  const baselineResult = def.simulate(baseParams);

  // Tunable engineering design variables (geometry + controllable operating levers, NOT pollutant/flow load)
  const tunable: ParameterSpec[] = def.parameters.filter(
    (p) =>
      p.type === 'number' &&
      p.min !== undefined &&
      p.max !== undefined &&
      (p.group === 'geometrical' ||
        (p.group === 'operating' &&
          !['gas_flow_rate', 'inlet_flow_nm3s', 'gas_temperature'].includes(p.key)))
  );

  const scoreResult = (res: SimulationResult): number => {
    const effPenalty =
      res.collectionEfficiency < constraints.minEfficiencyPct
        ? (constraints.minEfficiencyPct - res.collectionEfficiency) * 180
        : 0;
    const dpPenalty =
      res.pressureDropPa > constraints.maxPressureDropPa
        ? ((res.pressureDropPa - constraints.maxPressureDropPa) / 100) * 15
        : 0;
    const outletPenalty =
      res.outletConcentration > constraints.maxOutletConc
        ? ((res.outletConcentration - constraints.maxOutletConc) / Math.max(1, constraints.maxOutletConc)) * 220
        : 0;
    const errorWarnings = res.warnings.filter((w) => w.severity === 'error').length * 300;
    const totalPenalty = effPenalty + dpPenalty + outletPenalty + errorWarnings;

    if (constraints.objective === 'max_efficiency') {
      return totalPenalty - res.collectionEfficiency * 10 + res.pressureDropPa * 0.002;
    }
    if (constraints.objective === 'min_energy') {
      return totalPenalty + res.energyConsumptionKw * 2.5;
    }
    // min_cost
    return totalPenalty + res.operatingCostUsdHr * 8 + res.capitalCostEstimateUsd * 0.00025;
  };

  let bestParams: ParameterValues = { ...baseParams };
  let bestResult = baselineResult;
  let bestScore = scoreResult(bestResult);
  let iterations = 0;

  // 3 rounds of coordinate search across each tunable parameter
  for (let round = 0; round < 3; round++) {
    for (const spec of tunable) {
      const minV = spec.min!;
      const maxV = spec.max!;
      const steps = round === 0 ? 11 : 7;
      const currentVal = Number(bestParams[spec.key] ?? spec.defaultValue);
      const span = round === 0 ? maxV - minV : (maxV - minV) * (round === 1 ? 0.35 : 0.14);
      const lo = round === 0 ? minV : clamp(currentVal - span / 2, minV, maxV);
      const hi = round === 0 ? maxV : clamp(currentVal + span / 2, minV, maxV);

      for (let i = 0; i < steps; i++) {
        const raw = lo + ((hi - lo) * i) / (steps - 1);
        const stepSize = spec.step ?? 0.01;
        const snapped = clamp(Math.round(raw / stepSize) * stepSize, minV, maxV);
        const candParams = { ...bestParams, [spec.key]: Number(snapped.toFixed(4)) };
        const candRes = def.simulate(candParams);
        const candScore = scoreResult(candRes);
        iterations++;

        if (candScore < bestScore) {
          bestScore = candScore;
          bestParams = candParams;
          bestResult = candRes;
        }
      }
    }
  }

  const feasible =
    bestResult.collectionEfficiency >= constraints.minEfficiencyPct &&
    bestResult.pressureDropPa <= constraints.maxPressureDropPa &&
    bestResult.outletConcentration <= constraints.maxOutletConc &&
    bestResult.warnings.filter((w) => w.severity === 'error').length === 0;

  const notes = feasible
    ? `Found feasible configuration meeting ≥${constraints.minEfficiencyPct}% efficiency, ≤${constraints.maxPressureDropPa} Pa ΔP, and ≤${constraints.maxOutletConc} ${bestResult.outletUnit} outlet.`
    : `Best compromise found after ${iterations} evaluations. No combination inside single-unit bounds satisfied all hard constraints simultaneously — consider relaxing ΔP or switching APCD technology.`;

  return {
    feasible,
    optimizedParams: bestParams,
    baselineResult,
    optimizedResult: bestResult,
    iterations,
    notes,
  };
}
