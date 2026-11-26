import React, { useState } from 'react';
import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { useProjectStore } from '../../state/projectStore';

export const ProjectModal: React.FC = () => {
  const {
    showSaveModal,
    setShowSaveModal,
    deviceId,
    savedDesigns,
    saveDesign,
    loadDesign,
    deleteDesign,
  } = useProjectStore();

  const [designName, setDesignName] = useState('');

  if (!showSaveModal) return null;

  const def = DEVICE_REGISTRY[deviceId];

  return (
    <div className="no-print fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#22262D] border border-[#343B46] rounded-sm shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[#17191E] border-b border-[#343B46] flex items-center justify-between">
          <span className="text-[12px] font-bold uppercase tracking-wider text-[#E6EAF0] flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#4C9EFF]" />
            Project & Configuration Manager
          </span>
          <button
            onClick={() => setShowSaveModal(false)}
            className="text-[#9BA5B3] hover:text-[#E6EAF0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Save Current Configuration */}
          <div className="bg-[#17191E] border border-[#343B46] rounded-sm p-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase text-[#4C9EFF]">
              Save Current {def.shortName} Configuration
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder={`e.g. ${def.shortName} Optimized v1`}
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
                className="flex-1 bg-[#22262D] border border-[#343B46] focus:border-[#4C9EFF] rounded-sm px-2.5 py-1.5 text-[12px] text-[#E6EAF0] outline-none"
              />
              <button
                onClick={() => {
                  saveDesign(designName);
                  setDesignName('');
                }}
                className="px-3 py-1.5 rounded-sm bg-[#4C9EFF] hover:bg-[#62AAFF] text-[#17191E] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </div>

          {/* Saved List */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase text-[#9BA5B3]">
              Saved Engineering Configurations ({savedDesigns.length})
            </div>
            {savedDesigns.length === 0 ? (
              <div className="text-[11px] text-[#9BA5B3] bg-[#17191E] border border-[#343B46] rounded-sm p-3">
                No saved configurations yet. Save your current experiment above to resume or compare later.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {savedDesigns.map((snap) => (
                  <div
                    key={snap.id}
                    className="bg-[#17191E] border border-[#343B46] rounded-sm px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold text-[#E6EAF0] truncate">
                        {snap.name}
                      </div>
                      <div className="text-[10px] font-mono-tech text-[#9BA5B3]">
                        {DEVICE_REGISTRY[snap.deviceId]?.shortName} · Eff{' '}
                        {snap.result.collectionEfficiency.toFixed(1)}% · ΔP{' '}
                        {snap.result.pressureDropPa.toFixed(0)} Pa ·{' '}
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => loadDesign(snap)}
                        className="px-2.5 py-1 rounded-sm bg-[#22262D] border border-[#343B46] hover:border-[#4C9EFF] text-[11px] text-[#4C9EFF] cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        onClick={() => deleteDesign(snap.id)}
                        className="p-1 text-[#9BA5B3] hover:text-[#E45D62] cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
