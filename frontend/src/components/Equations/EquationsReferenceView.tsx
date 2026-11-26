import React from 'react';
import { BookOpen, CheckCircle2, PlayCircle } from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { runSimulation } from '../../simulation/simulationManager';
import { useProjectStore } from '../../state/projectStore';

export const EquationsReferenceView: React.FC = () => {
  const { deviceId, applyParamsBatch, setActiveTab } = useProjectStore();
  const def = DEVICE_REGISTRY[deviceId];

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-[#17191E] space-y-4">
      <div className="border-b border-[#343B46] pb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#E6EAF0] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4C9EFF]" />
            Engineering Database, Equations & Verification — {def.name}
          </h2>
          <p className="text-[11px] text-[#9BA5B3]">{def.description}</p>
        </div>
        <span className="text-[10px] font-mono-tech uppercase px-2 py-1 rounded-sm bg-[#22262D] border border-[#343B46] text-[#26C6A0]">
          {def.category} · {def.pollutantTarget}
        </span>
      </div>

      {/* Governing Equations */}
      <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4C9EFF]">
          Governing Equations & Empirical Correlations
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {def.equations.map((eq, i) => (
            <div key={i} className="bg-[#17191E] border border-[#343B46] rounded-sm p-2.5 space-y-1">
              <div className="text-[12px] font-semibold text-[#E6EAF0]">{eq.name}</div>
              <div className="font-mono-tech text-[11.5px] text-[#26C6A0] bg-[#22262D] px-2 py-1.5 rounded-sm border border-[#343B46]">
                {eq.formula}
              </div>
              <div className="text-[10.5px] text-[#9BA5B3]">
                <span className="text-[#E6EAF0]/80 font-medium">Variables:</span> {eq.variables}
              </div>
              <div className="text-[11px] text-[#9BA5B3]">{eq.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Assumptions, Validity & Literature */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
            Applicable Assumptions
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#9BA5B3]">
            {def.assumptions.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6A23C] mb-2">
            Validity Range & Operating Limits
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#9BA5B3]">
            {def.validityNotes.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </div>
        <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4C9EFF] mb-2">
            Technical Literature References
          </div>
          <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#9BA5B3]">
            {def.references.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Standardized Parameter Dictionary */}
      <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E6EAF0] mb-2">
          Standardized Parameter Specification Database
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-[#343B46] text-[#9BA5B3] text-left">
                <th className="py-1.5">Parameter</th>
                <th className="py-1.5">Group</th>
                <th className="py-1.5">Unit</th>
                <th className="py-1.5 text-right">Min</th>
                <th className="py-1.5 text-right">Default</th>
                <th className="py-1.5 text-right">Max</th>
                <th className="py-1.5 pl-3">Validity / Notes</th>
              </tr>
            </thead>
            <tbody>
              {def.parameters.map((p) => (
                <tr key={p.key} className="border-b border-[#343B46]/50">
                  <td className="py-1.5 text-[#E6EAF0] font-medium">{p.label}</td>
                  <td className="py-1.5 text-[#9BA5B3] uppercase text-[10px]">{p.group}</td>
                  <td className="py-1.5 font-mono-tech text-[#4C9EFF]">{p.unit}</td>
                  <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">
                    {p.min ?? '-'}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#E6EAF0]">
                    {p.defaultValue}
                  </td>
                  <td className="py-1.5 text-right font-mono-tech text-[#9BA5B3]">
                    {p.max ?? '-'}
                  </td>
                  <td className="py-1.5 pl-3 text-[#9BA5B3]">{p.validityRange ?? p.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verification Calculation Test Cases */}
      <div className="bg-[#22262D] border border-[#343B46] rounded-sm p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#26C6A0] mb-2">
          Calculation Verification Test Cases (Live Solver Check)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {def.testCases.map((tc, idx) => {
            const out = runSimulation(deviceId, tc.inputs);
            const effOk =
              out.collectionEfficiency >= tc.expectedEfficiencyRange[0] &&
              out.collectionEfficiency <= tc.expectedEfficiencyRange[1];
            const dpOk =
              out.pressureDropPa >= tc.expectedPressureDropRange[0] &&
              out.pressureDropPa <= tc.expectedPressureDropRange[1];
            const pass = effOk && dpOk;

            return (
              <div
                key={idx}
                className="bg-[#17191E] border border-[#343B46] rounded-sm p-2.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 text-[11px]">
                  <div className="font-semibold text-[#E6EAF0] flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${pass ? 'text-[#26C6A0]' : 'text-[#E45D62]'}`}
                    />
                    {tc.name}
                    <span className="text-[10px] font-mono-tech text-[#26C6A0]">
                      [{pass ? 'VERIFIED' : 'OUT OF RANGE'}]
                    </span>
                  </div>
                  <div className="text-[#9BA5B3]">{tc.description}</div>
                  <div className="font-mono-tech text-[10.5px] text-[#E6EAF0]">
                    Simulated: Eff = {out.collectionEfficiency.toFixed(2)}% (Expected{' '}
                    {tc.expectedEfficiencyRange[0]}–{tc.expectedEfficiencyRange[1]}%) · ΔP ={' '}
                    {out.pressureDropPa.toFixed(0)} Pa (Expected {tc.expectedPressureDropRange[0]}–
                    {tc.expectedPressureDropRange[1]} Pa)
                  </div>
                </div>
                <button
                  onClick={() => {
                    applyParamsBatch(tc.inputs);
                    setActiveTab('workbench');
                  }}
                  className="px-2 py-1 rounded-sm bg-[#22262D] border border-[#343B46] hover:border-[#4C9EFF] text-[10px] text-[#4C9EFF] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <PlayCircle className="w-3 h-3" />
                  Load
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
