import React from 'react';
import { ChevronDown, Eye, EyeOff, Layers } from 'lucide-react';
import { DEVICE_LIST, DEVICE_REGISTRY } from '../../devices/registry';
import { useProjectStore } from '../../state/projectStore';

export const DeviceSidebar: React.FC = () => {
  const {
    deviceId,
    selectDevice,
    viewport,
    toggleComponentVisibility,
    updateViewport,
  } = useProjectStore();

  const activeDef = DEVICE_REGISTRY[deviceId];
  const particulateDevices = DEVICE_LIST.filter((d) => d.category === 'particulate');
  const gaseousDevices = DEVICE_LIST.filter((d) => d.category === 'gaseous');

  return (
    <aside className="no-print w-56 lg:w-60 bg-[#22262D] border-r border-[#343B46] flex flex-col shrink-0 overflow-hidden select-none">
      {/* DEVICE LIBRARY */}
      <div className="px-2.5 py-2 border-b border-[#343B46] flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-wider uppercase text-[#9BA5B3]">
          Device Library (10)
        </span>
        <span className="text-[10px] font-mono-tech text-[#4C9EFF]">APCD</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
        <div>
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3]/80 px-1.5 mb-1 font-semibold">
            Particulate Matter Control
          </div>
          <div className="space-y-1">
            {particulateDevices.map((dev) => {
              const selected = dev.id === deviceId;
              return (
                <button
                  key={dev.id}
                  onClick={() => selectDevice(dev.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-sm border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#4C9EFF]/18 border-[#4C9EFF]/70 text-[#E6EAF0]'
                      : 'bg-[#17191E]/60 border-transparent hover:border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium">{dev.shortName}</span>
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#4C9EFF]" />}
                  </div>
                  <div className="text-[10px] text-[#9BA5B3]/80 truncate">{dev.pollutantTarget}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[9px] uppercase tracking-wider text-[#9BA5B3]/80 px-1.5 mb-1 font-semibold">
            Gaseous & Vapor Control
          </div>
          <div className="space-y-1">
            {gaseousDevices.map((dev) => {
              const selected = dev.id === deviceId;
              return (
                <button
                  key={dev.id}
                  onClick={() => selectDevice(dev.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-sm border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#26C6A0]/16 border-[#26C6A0]/70 text-[#E6EAF0]'
                      : 'bg-[#17191E]/60 border-transparent hover:border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium">{dev.shortName}</span>
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-[#26C6A0]" />}
                  </div>
                  <div className="text-[10px] text-[#9BA5B3]/80 truncate">{dev.pollutantTarget}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SCENE OBJECTS OUTLINER (Blender Outliner style) */}
      <div className="border-t border-[#343B46] bg-[#17191E]/75 flex flex-col max-h-[42%]">
        <div className="px-2.5 py-1.5 border-b border-[#343B46] flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wider uppercase text-[#9BA5B3] flex items-center gap-1.5">
            <Layers className="w-3 h-3 text-[#4C9EFF]" />
            Scene Objects
          </span>
          <span className="text-[10px] text-[#9BA5B3] font-mono-tech">
            {activeDef.components.length}
          </span>
        </div>

        <div className="overflow-y-auto p-1.5 space-y-0.5">
          {activeDef.components.map((comp) => {
            const isHidden = !!viewport.hiddenComponents[comp.id];
            const isHighlighted = viewport.highlightedComponent === comp.id;
            return (
              <div
                key={comp.id}
                onMouseEnter={() => updateViewport({ highlightedComponent: comp.id })}
                onMouseLeave={() => updateViewport({ highlightedComponent: null })}
                className={`flex items-center justify-between px-2 py-1 rounded-sm text-[11px] transition-colors ${
                  isHighlighted ? 'bg-[#4C9EFF]/15 text-[#E6EAF0]' : 'text-[#9BA5B3] hover:bg-[#22262D]'
                }`}
                title={comp.role}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <ChevronDown className="w-3 h-3 text-[#9BA5B3]/60 shrink-0" />
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: comp.color }}
                  />
                  <span className={`truncate ${isHidden ? 'line-through opacity-50' : 'text-[#E6EAF0]'}`}>
                    {comp.name}
                  </span>
                </div>
                <button
                  onClick={() => toggleComponentVisibility(comp.id)}
                  className="p-0.5 text-[#9BA5B3] hover:text-[#4C9EFF] cursor-pointer shrink-0"
                  title={isHidden ? 'Show component' : 'Hide component'}
                >
                  {isHidden ? <EyeOff className="w-3.5 h-3.5 text-[#E45D62]" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
