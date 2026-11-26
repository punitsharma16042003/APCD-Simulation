import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Box,
  BookmarkPlus,
  FileText,
  FolderOpen,
  GitCompare,
  RotateCcw,
  Sliders,
  Sparkles,
  Wind,
} from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { useProjectStore } from '../../state/projectStore';
import { WorkspaceTab } from '../../types/apcd';

const TABS: Array<{ id: WorkspaceTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'workbench', label: '3D Workbench', icon: Box },
  { id: 'analytics', label: 'Analytics & Sensitivity', icon: BarChart3 },
  { id: 'comparison', label: 'Compare Designs', icon: GitCompare },
  { id: 'optimization', label: 'Optimizer', icon: Sparkles },
  { id: 'equations', label: 'Equations & DB', icon: BookOpen },
  { id: 'reports', label: 'Reports', icon: FileText },
];

export const Topbar: React.FC = () => {
  const {
    deviceId,
    activeTab,
    setActiveTab,
    applyPreset,
    setBaselineFromCurrent,
    setShowSaveModal,
    resetDevice,
    backendConnected,
    lastRunSource,
  } = useProjectStore();

  const def = DEVICE_REGISTRY[deviceId];

  return (
    <header className="no-print h-11 bg-[#17191E] border-b border-[#343B46] px-3 flex items-center justify-between gap-3 shrink-0 select-none">
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-sm bg-[#4C9EFF]/15 border border-[#4C9EFF]/50 flex items-center justify-center shrink-0">
          <Wind className="w-4 h-4 text-[#4C9EFF]" />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[13px] tracking-wider text-[#E6EAF0]">APCD LAB</span>
            <span className="hidden md:inline text-[10px] px-1.5 py-0.5 rounded-sm bg-[#22262D] border border-[#343B46] text-[#9BA5B3] font-mono-tech">
              v1.0
            </span>
          </div>
          <div className="hidden lg:block text-[9px] tracking-[0.14em] text-[#9BA5B3] uppercase">
            Design · Simulate · Analyze · Optimize
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <nav className="flex items-center gap-0.5 bg-[#22262D] p-0.5 rounded-sm border border-[#343B46] overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-2.5 py-1 rounded-sm text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#4C9EFF] text-[#17191E] font-semibold'
                  : 'text-[#9BA5B3] hover:text-[#E6EAF0] hover:bg-[#272C35]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Workspace Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Preset Selector */}
        <div className="hidden xl:flex items-center gap-1 bg-[#22262D] border border-[#343B46] rounded-sm px-2 py-1">
          <Sliders className="w-3 h-3 text-[#4C9EFF]" />
          <select
            aria-label="Load Industrial Preset"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) applyPreset(e.target.value);
              e.target.value = '';
            }}
            className="bg-transparent text-[11px] text-[#E6EAF0] outline-none cursor-pointer max-w-[170px]"
          >
            <option value="" className="bg-[#22262D]">
              Load {def.shortName} Preset...
            </option>
            {def.presets.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#22262D]">
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setBaselineFromCurrent()}
          className="px-2 py-1 rounded-sm bg-[#22262D] border border-[#343B46] text-[11px] text-[#E6EAF0] hover:border-[#4C9EFF] flex items-center gap-1 cursor-pointer"
          title="Capture current parameters as Baseline for comparison"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-[#26C6A0]" />
          <span className="hidden md:inline">Set Baseline</span>
        </button>

        <button
          onClick={() => setShowSaveModal(true)}
          className="px-2 py-1 rounded-sm bg-[#22262D] border border-[#343B46] text-[11px] text-[#E6EAF0] hover:border-[#4C9EFF] flex items-center gap-1 cursor-pointer"
          title="Save / Load Saved Engineering Designs"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#4C9EFF]" />
          <span className="hidden md:inline">Projects</span>
        </button>

        <button
          onClick={resetDevice}
          className="p-1.5 rounded-sm bg-[#22262D] border border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0] cursor-pointer"
          title="Reset Device to Default"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <div
          className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-sm bg-[#22262D] border border-[#343B46] text-[10px] font-mono-tech"
          title={
            backendConnected
              ? 'FastAPI engineering backend connected'
              : 'Running instant client-side TypeScript engineering solver'
          }
        >
          <Activity
            className={`w-3 h-3 ${backendConnected ? 'text-[#26C6A0]' : 'text-[#4C9EFF]'}`}
          />
          <span className="text-[#9BA5B3]">
            {backendConnected && lastRunSource === 'fastapi' ? 'API' : 'LOCAL'}
          </span>
        </div>
      </div>
    </header>
  );
};
