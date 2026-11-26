import React from 'react';
import { AlertTriangle, Cpu, Info, TrendingUp } from 'lucide-react';
import { useProjectStore } from '../../state/projectStore';

export const RelationshipInspector: React.FC = () => {
  const { result, selectedParamKey } = useProjectStore();
  const detail = result.parameterEffects[selectedParamKey];

  if (!detail) {
    return (
      <div className="p-3 text-[11px] text-[#9BA5B3]">
        Select or adjust any parameter above to inspect its live physical and performance relationships.
      </div>
    );
  }

  return (
    <div className="bg-[#17191E] border border-[#343B46] rounded-sm p-2.5 space-y-2 text-[11px]">
      <div className="flex items-center justify-between gap-2 border-b border-[#343B46] pb-1.5">
        <span className="font-semibold text-[#4C9EFF] uppercase tracking-wider text-[10px]">
          Parameter Effect Inspector
        </span>
        <span className="text-[11px] font-medium text-[#E6EAF0] truncate">
          {detail.parameterLabel}
        </span>
      </div>

      {/* Live Engineering Indicators */}
      {detail.indicators.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5">
          {detail.indicators.map((ind, idx) => (
            <div
              key={idx}
              className="bg-[#22262D] border border-[#343B46] rounded-sm px-2 py-1"
            >
              <div className="text-[9px] uppercase text-[#9BA5B3] truncate">{ind.label}</div>
              <div className="text-[12px] font-mono-tech font-semibold text-[#E6EAF0]">
                {ind.value}{' '}
                <span className="text-[10px] font-normal text-[#9BA5B3]">{ind.unit}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 1. Physical Effect */}
      <div className="space-y-0.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#26C6A0]">
          <Cpu className="w-3 h-3" />
          1. Physical Effect
        </div>
        <p className="text-[#E6EAF0]/90 leading-snug">{detail.physicalEffect}</p>
      </div>

      {/* 2. Performance Effect (from actual solver perturbation) */}
      <div className="space-y-0.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#4C9EFF]">
          <TrendingUp className="w-3 h-3" />
          2. Performance Sensitivity (Live Solver)
        </div>
        <p className="text-[#E6EAF0]/90 font-mono-tech text-[10.5px] leading-snug bg-[#22262D] px-2 py-1 rounded-sm border border-[#343B46]">
          {detail.performanceEffect}
        </p>
      </div>

      {/* 3. Engineering Explanation */}
      <div className="space-y-0.5">
        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[#9BA5B3]">
          <Info className="w-3 h-3" />
          3. Engineering Explanation
        </div>
        <p className="text-[#9BA5B3] leading-snug">{detail.engineeringExplanation}</p>
      </div>

      {/* 4. Design Warning */}
      {detail.designWarning && (
        <div className="bg-[#E6A23C]/12 border border-[#E6A23C]/50 rounded-sm p-2 flex items-start gap-1.5 text-[#E6A23C]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <div>
            <div className="text-[10px] font-semibold uppercase">4. Design Warning</div>
            <div className="text-[11px] leading-snug">{detail.designWarning}</div>
          </div>
        </div>
      )}
    </div>
  );
};
