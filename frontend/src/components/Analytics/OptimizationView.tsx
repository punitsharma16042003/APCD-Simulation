import React, { useState } from 'react';
import { CheckCircle2, Play, Sparkles, XCircle } from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { OptimizationOutcome, optimizeDeviceDesign } from '../../simulation/simulationManager';
import { useProjectStore } from '../../state/projectStore';

export const OptimizationView: React.FC = () => {
  const { deviceId, params, result, applyParamsBatch, setActiveTab } = useProjectStore();
  const def = DEVICE_REGISTRY[deviceId];

  const [minEff, setMinEff] = useState<number>(
    deviceId === 'settling' ? 75 : deviceId === 'cyclone' ? 88 : 96
  );
  const [maxDp, setMaxDp] = useState<number>(Math.max(1200, Math.round(result.pressureDropPa * 1.2)));
  const [maxOutlet, setMaxOutlet] = useState<number>(
    Math.max(5, Math.round(result.outletConcentration * 0.7))
  );
  const [objective, setObjective] = useState<'min_cost' | 'max_efficiency' | 'min_energy'>('min_cost');
  const [outcome, setOutcome] = useState<OptimizationOutcome | null>(null);

  const handleRunOptimize = () => {
    const res = optimizeDeviceDesign(deviceId, params, {
      minEfficiencyPct: minEff,
      maxPressureDropPa: maxDp,
      maxOutletConc: maxOutlet,
      objective,
    });
    setOutcome(res);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-[#17191E] space-y-4">
      <div className="border-b border-[#343B46] pb-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#E6EAF0] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#4C9EFF]" />
          Constraint-Driven Design Optimizer — {def.name}
        </h2>
        <p className="text-[11px] text-[#9BA5B3]">
          Automatically searches geometrical and controllable operating parameters (holding process gas flow & pollutant load fixed) to meet emission targets at minimum cost or energy.
        </p>
      </div>

      {/* Constraints Form */}
      <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-[10px] uppercase text-[#9BA5B3] mb-1">
            Min Efficiency (%)
          </label>
          <input
            type="number"
            min={50}
            max={99.9}
            step={0.5}
            value={minEff}
            onChange={(e) => setMinEff(parseFloat(e.target.value) || 85)}
            className="w-full bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 text-[12px] font-mono-tech text-[#E6EAF0]"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-[#9BA5B3] mb-1">
            Max Pressure Drop (Pa)
          </label>
          <input
            type="number"
            min={100}
            max={20000}
            step={50}
            value={maxDp}
            onChange={(e) => setMaxDp(parseFloat(e.target.value) || 1800)}
            className="w-full bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 text-[12px] font-mono-tech text-[#E6EAF0]"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-[#9BA5B3] mb-1">
            Max Outlet ({result.outletUnit})
          </label>
          <input
            type="number"
            min={1}
            max={5000}
            step={5}
            value={maxOutlet}
            onChange={(e) => setMaxOutlet(parseFloat(e.target.value) || 50)}
            className="w-full bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 text-[12px] font-mono-tech text-[#E6EAF0]"
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase text-[#9BA5B3] mb-1">
            Optimization Objective
          </label>
          <select
            value={objective}
            onChange={(e) => setObjective(e.target.value as typeof objective)}
            className="w-full bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5 text-[12px] text-[#E6EAF0]"
          >
            <option value="min_cost">Minimize OPEX & CAPEX</option>
            <option value="max_efficiency">Maximize Collection Efficiency</option>
            <option value="min_energy">Minimize Power (kW)</option>
          </select>
        </div>
        <button
          onClick={handleRunOptimize}
          className="px-4 py-1.5 rounded-sm bg-[#4C9EFF] hover:bg-[#62AAFF] text-[#17191E] font-bold text-[12px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer h-[34px]"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Optimize Design
        </button>
      </div>

      {outcome && (
        <div className="space-y-4">
          <div
            className={`p-3 rounded-sm border flex flex-wrap items-center justify-between gap-3 ${
              outcome.feasible
                ? 'bg-[#26C6A0]/10 border-[#26C6A0]/60 text-[#E6EAF0]'
                : 'bg-[#E6A23C]/10 border-[#E6A23C]/60 text-[#E6EAF0]'
            }`}
          >
            <div className="flex items-center gap-2 text-[12px]">
              {outcome.feasible ? (
                <CheckCircle2 className="w-4 h-4 text-[#26C6A0] shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-[#E6A23C] shrink-0" />
              )}
              <div>
                <div className="font-semibold">
                  {outcome.feasible ? 'Feasible Optimal Design Found' : 'Best Compromise Solution'}{' '}
                  <span className="text-[11px] font-mono-tech text-[#9BA5B3]">
                    ({outcome.iterations} solver evaluations)
                  </span>
                </div>
                <div className="text-[11px] text-[#9BA5B3]">{outcome.notes}</div>
              </div>
            </div>

            <button
              onClick={() => {
                applyParamsBatch(outcome.optimizedParams);
                setActiveTab('workbench');
              }}
              className="px-3 py-1.5 rounded-sm bg-[#26C6A0] hover:bg-[#35D7B0] text-[#17191E] font-bold text-[11px] uppercase tracking-wider cursor-pointer"
            >
              Apply to 3D Workbench
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
              <div className="text-[11px] font-semibold uppercase text-[#E6EAF0] mb-2">
                Performance Improvement
              </div>
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                    <th className="py-1.5">Metric</th>
                    <th className="py-1.5 text-right">Current</th>
                    <th className="py-1.5 text-right">Optimized</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [
                      'Efficiency (%)',
                      outcome.baselineResult.collectionEfficiency.toFixed(2),
                      outcome.optimizedResult.collectionEfficiency.toFixed(2),
                    ],
                    [
                      `Outlet (${outcome.optimizedResult.outletUnit})`,
                      outcome.baselineResult.outletConcentration.toFixed(1),
                      outcome.optimizedResult.outletConcentration.toFixed(1),
                    ],
                    [
                      'Pressure Drop (Pa)',
                      outcome.baselineResult.pressureDropPa.toFixed(0),
                      outcome.optimizedResult.pressureDropPa.toFixed(0),
                    ],
                    [
                      'Power (kW)',
                      outcome.baselineResult.energyConsumptionKw.toFixed(2),
                      outcome.optimizedResult.energyConsumptionKw.toFixed(2),
                    ],
                    [
                      'Hourly Cost ($/hr)',
                      outcome.baselineResult.operatingCostUsdHr.toFixed(2),
                      outcome.optimizedResult.operatingCostUsdHr.toFixed(2),
                    ],
                  ].map(([lbl, cur, opt]) => (
                    <tr key={lbl} className="border-b border-[#343B46]/50">
                      <td className="py-1.5 text-[#E6EAF0]">{lbl}</td>
                      <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">{cur}</td>
                      <td className="py-1.5 text-right font-mono-tech font-semibold text-[#26C6A0]">
                        {opt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
              <div className="text-[11px] font-semibold uppercase text-[#E6EAF0] mb-2">
                Recommended Parameter Changes
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto text-[11px]">
                {def.parameters.map((spec) => {
                  const before = params[spec.key];
                  const after = outcome.optimizedParams[spec.key];
                  if (before === after) return null;
                  return (
                    <div
                      key={spec.key}
                      className="flex items-center justify-between bg-[#17191E] border border-[#343B46] rounded-sm px-2.5 py-1.5"
                    >
                      <span className="text-[#E6EAF0]">{spec.label}</span>
                      <span className="font-mono-tech">
                        <span className="text-[#9BA5B3]">{before}</span>
                        <span className="mx-1.5 text-[#4C9EFF]">→</span>
                        <span className="text-[#26C6A0] font-semibold">
                          {after} {spec.unit}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
