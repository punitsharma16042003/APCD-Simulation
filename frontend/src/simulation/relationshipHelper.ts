import { ParameterEffectDetail, ParameterSpec, ParameterValues } from '../types/apcd';
import { clamp, num } from './physicsCommon';

export interface CoreOutputs {
  efficiency: number;
  pressureDropPa: number;
  energyKw: number;
  outletConc: number;
  specificValue: number;
  specificLabel: string;
  specificUnit: string;
}

export interface ParameterKnowledge {
  physical: (val: number | string, p: ParameterValues, out: CoreOutputs) => string;
  explanation: string;
  warning?: (val: number | string, p: ParameterValues, out: CoreOutputs) => string | null;
  indicators?: (val: number | string, p: ParameterValues, out: CoreOutputs) => Array<{
    label: string;
    value: string;
    unit: string;
  }>;
}

/**
 * Generates live Parameter-to-Performance relationships directly from the
 * device's actual engineering solver using local perturbation sensitivity.
 */
export function buildDynamicParameterEffects(
  specs: ParameterSpec[],
  params: ParameterValues,
  baseOut: CoreOutputs,
  solveCore: (p: ParameterValues) => CoreOutputs,
  knowledgeMap: Record<string, ParameterKnowledge>
): Record<string, ParameterEffectDetail> {
  const result: Record<string, ParameterEffectDetail> = {};

  for (const spec of specs) {
    const val = params[spec.key] ?? spec.defaultValue;
    const kn = knowledgeMap[spec.key];

    let performanceEffect = '';
    if (spec.type === 'number' && typeof val === 'number') {
      const minV = spec.min ?? val * 0.5;
      const maxV = spec.max ?? val * 1.5;
      // Perturb by +10% (or -10% if near upper bound)
      const delta = Math.max(spec.step ?? 0.01, Math.abs(val) * 0.1);
      const upVal = clamp(val + delta, minV, maxV);
      const actualDelta = upVal - val;

      let pertOut: CoreOutputs;
      let dirLabel = '+10%';
      if (Math.abs(actualDelta) > 1e-9) {
        pertOut = solveCore({ ...params, [spec.key]: upVal });
        dirLabel = `+${((actualDelta / Math.max(1e-9, Math.abs(val))) * 100).toFixed(0)}%`;
      } else {
        const downVal = clamp(val - delta, minV, maxV);
        pertOut = solveCore({ ...params, [spec.key]: downVal });
        dirLabel = `-${(((val - downVal) / Math.max(1e-9, Math.abs(val))) * 100).toFixed(0)}%`;
      }

      const dEff = pertOut.efficiency - baseOut.efficiency;
      const dDp = pertOut.pressureDropPa - baseOut.pressureDropPa;
      const dKw = pertOut.energyKw - baseOut.energyKw;
      const dSpec = pertOut.specificValue - baseOut.specificValue;

      const fmtSign = (x: number, digits = 2) =>
        `${x >= 0 ? '+' : ''}${x.toFixed(digits)}`;

      performanceEffect =
        `Model perturbation (${dirLabel} ${spec.label}): ` +
        `Efficiency ${fmtSign(dEff, 2)}%, ` +
        `ΔP ${fmtSign(dDp, 1)} Pa, ` +
        `Power ${fmtSign(dKw, 2)} kW, ` +
        `${baseOut.specificLabel} ${fmtSign(dSpec, 2)} ${baseOut.specificUnit}.`;
    } else if (spec.type === 'select' && spec.options && spec.options.length > 1) {
      const alt = spec.options.find((o) => o.value !== val) ?? spec.options[0];
      const altOut = solveCore({ ...params, [spec.key]: alt.value });
      const dEff = altOut.efficiency - baseOut.efficiency;
      const dDp = altOut.pressureDropPa - baseOut.pressureDropPa;
      performanceEffect =
        `Switching to "${alt.label}" changes efficiency by ` +
        `${dEff >= 0 ? '+' : ''}${dEff.toFixed(2)}% and ΔP by ${dDp >= 0 ? '+' : ''}${dDp.toFixed(1)} Pa.`;
    }

    const physicalEffect = kn
      ? kn.physical(val, params, baseOut)
      : `Modifying ${spec.label} (${val} ${spec.unit}) updates the operating point directly in the engineering solver.`;

    const engineeringExplanation = kn
      ? kn.explanation
      : spec.description;

    const designWarning = kn?.warning ? kn.warning(val, params, baseOut) : null;

    const indicators = kn?.indicators
      ? kn.indicators(val, params, baseOut)
      : [
          { label: 'Efficiency', value: baseOut.efficiency.toFixed(2), unit: '%' },
          { label: 'Pressure Drop', value: baseOut.pressureDropPa.toFixed(0), unit: 'Pa' },
        ];

    result[spec.key] = {
      parameterKey: spec.key,
      parameterLabel: spec.label,
      physicalEffect,
      performanceEffect,
      engineeringExplanation,
      designWarning,
      indicators,
    };
  }

  return result;
}

export { num };
