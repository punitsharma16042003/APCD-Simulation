import { create } from 'zustand';
import { DEVICE_REGISTRY, getDefaultParams } from '../devices/registry';
import { runSimulation } from '../simulation/simulationManager';
import {
  DesignSnapshot,
  DeviceId,
  ParameterValues,
  SimulationResult,
  WorkspaceTab,
} from '../types/apcd';

export interface ViewportSettings {
  cameraMode: 'perspective' | 'orthographic';
  showGrid: boolean;
  explodeFactor: number;
  cutawayEnabled: boolean;
  cutawayAxis: 'x' | 'y' | 'z';
  cutawayOffset: number; // -1 to 1
  animateFlow: boolean;
  flowSpeed: number;
  wireframe: boolean;
  cameraPreset: 'iso' | 'front' | 'side' | 'top';
  cameraResetTrigger: number;
  hiddenComponents: Record<string, boolean>;
  highlightedComponent: string | null;
}

const STORAGE_KEY = 'apcd_lab_saved_designs_v1';

function loadSavedSnapshots(): DesignSnapshot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSnapshots(list: DesignSnapshot[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

interface ProjectStore {
  deviceId: DeviceId;
  params: ParameterValues;
  result: SimulationResult;
  baseline: DesignSnapshot;
  savedDesigns: DesignSnapshot[];
  activeTab: WorkspaceTab;
  selectedParamKey: string;
  autoSimulate: boolean;
  backendConnected: boolean;
  lastRunSource: 'local' | 'fastapi';
  viewport: ViewportSettings;
  showSaveModal: boolean;

  selectDevice: (id: DeviceId) => void;
  updateParam: (key: string, value: number | string) => void;
  applyParamsBatch: (nextParams: ParameterValues) => void;
  applyPreset: (presetId: string) => void;
  runSim: () => void;
  resetDevice: () => void;
  setBaselineFromCurrent: (label?: string) => void;
  saveDesign: (name: string) => void;
  loadDesign: (snapshot: DesignSnapshot) => void;
  deleteDesign: (id: string) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  setSelectedParamKey: (key: string) => void;
  setAutoSimulate: (v: boolean) => void;
  setShowSaveModal: (v: boolean) => void;
  updateViewport: (patch: Partial<ViewportSettings>) => void;
  toggleComponentVisibility: (componentId: string) => void;
  triggerCameraPreset: (preset: 'iso' | 'front' | 'side' | 'top') => void;
  checkBackendHealth: () => Promise<void>;
}

const initialDevice: DeviceId = 'cyclone';
const initialParams = getDefaultParams(initialDevice);
const initialResult = runSimulation(initialDevice, initialParams);

export const useProjectStore = create<ProjectStore>((set, get) => ({
  deviceId: initialDevice,
  params: initialParams,
  result: initialResult,
  baseline: {
    id: 'baseline-initial',
    name: 'Baseline Default',
    deviceId: initialDevice,
    createdAt: new Date().toISOString(),
    params: { ...initialParams },
    result: initialResult,
  },
  savedDesigns: loadSavedSnapshots(),
  activeTab: 'workbench',
  selectedParamKey: DEVICE_REGISTRY[initialDevice].parameters[0].key,
  autoSimulate: true,
  backendConnected: false,
  lastRunSource: 'local',
  showSaveModal: false,
  viewport: {
    cameraMode: 'perspective',
    showGrid: true,
    explodeFactor: 0,
    cutawayEnabled: false,
    cutawayAxis: 'z',
    cutawayOffset: 0.0,
    animateFlow: true,
    flowSpeed: 1.0,
    wireframe: false,
    cameraPreset: 'iso',
    cameraResetTrigger: 0,
    hiddenComponents: {},
    highlightedComponent: null,
  },

  selectDevice: (id) => {
    const def = DEVICE_REGISTRY[id];
    const nextParams = getDefaultParams(id);
    const nextResult = runSimulation(id, nextParams);
    set((state) => ({
      deviceId: id,
      params: nextParams,
      result: nextResult,
      selectedParamKey: def.parameters[0].key,
      baseline: {
        id: `baseline-${id}`,
        name: `${def.shortName} Baseline`,
        deviceId: id,
        createdAt: new Date().toISOString(),
        params: { ...nextParams },
        result: nextResult,
      },
      viewport: {
        ...state.viewport,
        hiddenComponents: {},
        highlightedComponent: null,
        explodeFactor: 0,
        cutawayEnabled: false,
        cameraResetTrigger: state.viewport.cameraResetTrigger + 1,
      },
    }));
  },

  updateParam: (key, value) => {
    const { deviceId, params, autoSimulate } = get();
    const nextParams = { ...params, [key]: value };
    const nextResult = autoSimulate ? runSimulation(deviceId, nextParams) : get().result;
    set({
      params: nextParams,
      result: nextResult,
      selectedParamKey: key,
      lastRunSource: 'local',
    });
  },

  applyParamsBatch: (nextParams) => {
    const { deviceId } = get();
    const merged = { ...get().params, ...nextParams };
    const nextResult = runSimulation(deviceId, merged);
    set({
      params: merged,
      result: nextResult,
      lastRunSource: 'local',
    });
  },

  applyPreset: (presetId) => {
    const { deviceId } = get();
    const def = DEVICE_REGISTRY[deviceId];
    const preset = def.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const merged = { ...getDefaultParams(deviceId), ...preset.values };
    const nextResult = runSimulation(deviceId, merged);
    set({
      params: merged,
      result: nextResult,
      baseline: {
        id: `baseline-${presetId}`,
        name: preset.name,
        deviceId,
        createdAt: new Date().toISOString(),
        params: { ...merged },
        result: nextResult,
      },
    });
  },

  runSim: () => {
    const { deviceId, params, backendConnected } = get();
    const res = runSimulation(deviceId, params);
    set({ result: res, lastRunSource: 'local' });

    if (backendConnected) {
      fetch('/api/simulations/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId, params }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && typeof data.collectionEfficiency === 'number') {
            set({ lastRunSource: 'fastapi' });
          }
        })
        .catch(() => {});
    }
  },

  resetDevice: () => {
    const { deviceId } = get();
    const def = DEVICE_REGISTRY[deviceId];
    const nextParams = getDefaultParams(deviceId);
    const nextResult = runSimulation(deviceId, nextParams);
    set((state) => ({
      params: nextParams,
      result: nextResult,
      selectedParamKey: def.parameters[0].key,
      viewport: {
        ...state.viewport,
        explodeFactor: 0,
        cutawayEnabled: false,
        hiddenComponents: {},
        highlightedComponent: null,
        cameraResetTrigger: state.viewport.cameraResetTrigger + 1,
      },
    }));
  },

  setBaselineFromCurrent: (label) => {
    const { deviceId, params, result } = get();
    const def = DEVICE_REGISTRY[deviceId];
    set({
      baseline: {
        id: `baseline-${Date.now()}`,
        name: label ?? `${def.shortName} Custom Baseline`,
        deviceId,
        createdAt: new Date().toISOString(),
        params: { ...params },
        result,
      },
    });
  },

  saveDesign: (name) => {
    const { deviceId, params, result, savedDesigns, backendConnected } = get();
    const snap: DesignSnapshot = {
      id: `design-${Date.now()}`,
      name: name.trim() || `${DEVICE_REGISTRY[deviceId].shortName} Config`,
      deviceId,
      createdAt: new Date().toISOString(),
      params: { ...params },
      result,
    };
    const next = [snap, ...savedDesigns];
    persistSnapshots(next);
    set({ savedDesigns: next, showSaveModal: false });

    if (backendConnected) {
      fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: snap.name,
          device_id: snap.deviceId,
          params: snap.params,
          results: snap.result,
        }),
      }).catch(() => {});
    }
  },

  loadDesign: (snapshot) => {
    const def = DEVICE_REGISTRY[snapshot.deviceId];
    const nextParams = { ...getDefaultParams(snapshot.deviceId), ...snapshot.params };
    const nextResult = runSimulation(snapshot.deviceId, nextParams);
    set((state) => ({
      deviceId: snapshot.deviceId,
      params: nextParams,
      result: nextResult,
      selectedParamKey: def.parameters[0].key,
      activeTab: 'workbench',
      showSaveModal: false,
      viewport: {
        ...state.viewport,
        hiddenComponents: {},
        cameraResetTrigger: state.viewport.cameraResetTrigger + 1,
      },
    }));
  },

  deleteDesign: (id) => {
    const next = get().savedDesigns.filter((d) => d.id !== id);
    persistSnapshots(next);
    set({ savedDesigns: next });
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedParamKey: (selectedParamKey) => set({ selectedParamKey }),
  setAutoSimulate: (autoSimulate) => set({ autoSimulate }),
  setShowSaveModal: (showSaveModal) => set({ showSaveModal }),

  updateViewport: (patch) =>
    set((state) => ({ viewport: { ...state.viewport, ...patch } })),

  toggleComponentVisibility: (componentId) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        hiddenComponents: {
          ...state.viewport.hiddenComponents,
          [componentId]: !state.viewport.hiddenComponents[componentId],
        },
      },
    })),

  triggerCameraPreset: (preset) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        cameraPreset: preset,
        cameraResetTrigger: state.viewport.cameraResetTrigger + 1,
      },
    })),

  checkBackendHealth: async () => {
    const isStaticHost =
      import.meta.env.VITE_STATIC_MODE === 'true' ||
      (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io'));
    if (isStaticHost) {
      set({ backendConnected: false });
      return;
    }
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        set({ backendConnected: true });
      }
    } catch {
      set({ backendConnected: false });
    }
  },
}));
