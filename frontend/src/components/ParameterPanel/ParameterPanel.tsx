import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Play, Zap } from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { useProjectStore } from '../../state/projectStore';
import { ParameterGroup } from '../../types/apcd';
import { RelationshipInspector } from './RelationshipInspector';

const GROUP_META: Array<{ id: ParameterGroup; title: string }> = [
  { id: 'geometrical', title: 'Geometrical Parameters' },
  { id: 'operating', title: 'Operating Parameters' },
  { id: 'pollutant', title: 'Pollutant Characteristics' },
  { id: 'material', title: 'Material Properties' },
  { id: 'constraints', title: 'Design Constraints' },
];

export const ParameterPanel: React.FC = () => {
  const {
    deviceId,
    params,
    updateParam,
    runSim,
    selectedParamKey,
    setSelectedParamKey,
    autoSimulate,
    setAutoSimulate,
  } = useProjectStore();

  const def = DEVICE_REGISTRY[deviceId];

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    material: false,
    constraints: false,
  });

  const toggleGroup = (g: string) =>
    setCollapsed((prev) => ({ ...prev, [g]: !prev[g] }));

  return (
    <aside className="no-print w-80 xl:w-[340px] bg-[#22262D] border-l border-[#343B46] flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#343B46] flex items-center justify-between">
        <div>
          <div className="text-[10px] font-semibold tracking-wider uppercase text-[#9BA5B3]">
            Properties · Design Studio
          </div>
          <div className="text-[12px] font-semibold text-[#E6EAF0]">{def.shortName} Parameters</div>
        </div>
        <label className="flex items-center gap-1.5 text-[10px] text-[#9BA5B3] cursor-pointer">
          <input
            type="checkbox"
            checked={autoSimulate}
            onChange={(e) => setAutoSimulate(e.target.checked)}
            className="accent-[#4C9EFF]"
          />
          <Zap className="w-3 h-3 text-[#26C6A0]" />
          Auto
        </label>
      </div>

      {/* Scrollable Parameter Groups + Live Relationship Inspector */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {GROUP_META.map((grp) => {
          const items = def.parameters.filter((p) => p.group === grp.id);
          if (items.length === 0) return null;
          const isCollapsed = !!collapsed[grp.id];

          return (
            <div key={grp.id} className="bg-[#17191E]/70 border border-[#343B46] rounded-sm overflow-hidden">
              <button
                onClick={() => toggleGroup(grp.id)}
                className="w-full px-2.5 py-1.5 bg-[#272C35] flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#E6EAF0] cursor-pointer"
              >
                <span>{grp.title}</span>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-[#9BA5B3]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#9BA5B3]" />
                )}
              </button>

              {!isCollapsed && (
                <div className="p-2 space-y-2">
                  {items.map((spec) => {
                    const val = params[spec.key] ?? spec.defaultValue;
                    const isFocused = selectedParamKey === spec.key;

                    return (
                      <div
                        key={spec.key}
                        onClick={() => setSelectedParamKey(spec.key)}
                        className={`p-1.5 rounded-sm border transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-[#22262D] border-[#4C9EFF]/70'
                            : 'bg-transparent border-transparent hover:border-[#343B46]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11px] font-medium text-[#E6EAF0] truncate">
                              {spec.label}
                            </span>
                            {spec.affectsGeometry && (
                              <span
                                className="text-[9px] px-1 py-0 rounded-xs bg-[#4C9EFF]/20 text-[#4C9EFF] font-mono-tech shrink-0"
                                title="Updates 3D geometry live"
                              >
                                3D
                              </span>
                            )}
                          </div>

                          {spec.type === 'number' ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                min={spec.min}
                                max={spec.max}
                                step={spec.step}
                                value={val}
                                onChange={(e) => {
                                  const n = parseFloat(e.target.value);
                                  if (Number.isFinite(n)) updateParam(spec.key, n);
                                }}
                                className="w-18 bg-[#17191E] border border-[#343B46] focus:border-[#4C9EFF] rounded-sm px-1.5 py-0.5 text-right text-[11px] font-mono-tech text-[#E6EAF0] outline-none"
                              />
                              <span className="text-[10px] text-[#9BA5B3] w-11 truncate">
                                {spec.unit}
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {spec.type === 'number' && spec.min !== undefined && spec.max !== undefined && (
                          <input
                            type="range"
                            min={spec.min}
                            max={spec.max}
                            step={spec.step ?? 0.01}
                            value={Number(val)}
                            onChange={(e) => updateParam(spec.key, parseFloat(e.target.value))}
                            className="blender-slider w-full"
                          />
                        )}

                        {spec.type === 'select' && spec.options && (
                          <select
                            value={String(val)}
                            onChange={(e) => updateParam(spec.key, e.target.value)}
                            className="w-full bg-[#17191E] border border-[#343B46] rounded-sm px-2 py-1 text-[11px] text-[#E6EAF0] outline-none"
                          >
                            {spec.options.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-[#22262D]">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Live Parameter-to-Performance Relationship System */}
        <RelationshipInspector />
      </div>

      {/* Bottom Primary CTA */}
      <div className="p-2.5 border-t border-[#343B46] bg-[#17191E]">
        <button
          onClick={runSim}
          className="w-full py-2 rounded-sm bg-[#4C9EFF] hover:bg-[#62AAFF] active:bg-[#3A8BE8] text-[#17191E] font-bold text-[12px] tracking-wider uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Run Simulation
        </button>
      </div>
    </aside>
  );
};
