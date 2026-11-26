import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import {
  GizmoHelper,
  GizmoViewport,
  Grid,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from '@react-three/drei';
import * as THREE from 'three';
import {
  Box,
  Compass,
  Eye,
  Grid3X3,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';
import { DEVICE_REGISTRY } from '../../devices/registry';
import { DeviceModelRenderer } from '../../devices/DeviceModelRenderer';
import { useProjectStore } from '../../state/projectStore';

const CameraRig: React.FC<{
  cameraMode: 'perspective' | 'orthographic';
  preset: 'iso' | 'front' | 'side' | 'top';
  resetTrigger: number;
}> = ({ cameraMode, preset, resetTrigger }) => {
  const { camera } = useThree();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    const dist = 5.2;
    let pos: [number, number, number] = [3.6, 2.4, 3.8];
    if (preset === 'front') pos = [0, 0.2, dist];
    if (preset === 'side') pos = [dist, 0.2, 0];
    if (preset === 'top') pos = [0, dist, 0.01];
    camera.position.set(...pos);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [preset, resetTrigger, cameraMode, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.2}
      maxDistance={25}
    />
  );
};

export const Viewport3D: React.FC = () => {
  const {
    deviceId,
    params,
    result,
    viewport,
    updateViewport,
    triggerCameraPreset,
    resetDevice,
  } = useProjectStore();

  const def = DEVICE_REGISTRY[deviceId];

  const clippingPlanes = useMemo(() => {
    if (!viewport.cutawayEnabled) return [];
    const normal =
      viewport.cutawayAxis === 'x'
        ? new THREE.Vector3(-1, 0, 0)
        : viewport.cutawayAxis === 'y'
          ? new THREE.Vector3(0, -1, 0)
          : new THREE.Vector3(0, 0, -1);
    return [new THREE.Plane(normal, viewport.cutawayOffset)];
  }, [viewport.cutawayEnabled, viewport.cutawayAxis, viewport.cutawayOffset]);

  const cutPlanePos: [number, number, number] = useMemo(() => {
    if (viewport.cutawayAxis === 'x') return [viewport.cutawayOffset, 0, 0];
    if (viewport.cutawayAxis === 'y') return [0, viewport.cutawayOffset, 0];
    return [0, 0, viewport.cutawayOffset];
  }, [viewport.cutawayAxis, viewport.cutawayOffset]);

  const cutPlaneRot: [number, number, number] = useMemo(() => {
    if (viewport.cutawayAxis === 'x') return [0, Math.PI / 2, 0];
    if (viewport.cutawayAxis === 'y') return [Math.PI / 2, 0, 0];
    return [0, 0, 0];
  }, [viewport.cutawayAxis]);

  return (
    <div className="relative flex-1 h-full bg-[#1B2028] overflow-hidden select-none flex flex-col">
      {/* Top Viewport Overlay Bar (Blender-style header strip) */}
      <div className="h-9 bg-[#22262D]/95 border-b border-[#343B46] px-2.5 flex items-center justify-between gap-2 z-10 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[#4C9EFF] font-semibold tracking-wider uppercase flex items-center gap-1.5">
            <Box className="w-3.5 h-3.5" />
            3D VIEWPORT
          </span>
          <span className="text-[#343B46]">|</span>
          <span className="text-[#E6EAF0] font-medium truncate">{def.name}</span>
          <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-sm bg-[#17191E] border border-[#343B46] text-[10px] text-[#9BA5B3]">
            {viewport.cameraMode.toUpperCase()} · {viewport.showGrid ? 'GRID' : 'NO GRID'}
          </span>
        </div>

        {/* Camera & Viewport Controls */}
        <div className="flex items-center gap-1 flex-wrap">
          <div className="flex items-center bg-[#17191E] border border-[#343B46] rounded-sm overflow-hidden">
            {(['iso', 'front', 'side', 'top'] as const).map((p) => (
              <button
                key={p}
                onClick={() => triggerCameraPreset(p)}
                className={`px-2 py-1 text-[10px] uppercase font-medium transition-colors cursor-pointer ${
                  viewport.cameraPreset === p
                    ? 'bg-[#4C9EFF]/20 text-[#4C9EFF]'
                    : 'text-[#9BA5B3] hover:text-[#E6EAF0]'
                }`}
                title={`View ${p.toUpperCase()}`}
              >
                {p}
              </button>
            ))}
          </div>

          <button
            onClick={() =>
              updateViewport({
                cameraMode: viewport.cameraMode === 'perspective' ? 'orthographic' : 'perspective',
              })
            }
            className="px-2 py-1 rounded-sm bg-[#17191E] border border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0] flex items-center gap-1 cursor-pointer"
            title="Toggle Perspective / Orthographic Projection"
          >
            <Compass className="w-3 h-3 text-[#4C9EFF]" />
            <span className="text-[10px] font-medium">
              {viewport.cameraMode === 'perspective' ? 'PERSP' : 'ORTHO'}
            </span>
          </button>

          <button
            onClick={() => updateViewport({ showGrid: !viewport.showGrid })}
            className={`px-1.5 py-1 rounded-sm border flex items-center gap-1 cursor-pointer ${
              viewport.showGrid
                ? 'bg-[#4C9EFF]/15 border-[#4C9EFF]/50 text-[#4C9EFF]'
                : 'bg-[#17191E] border-[#343B46] text-[#9BA5B3]'
            }`}
            title="Toggle Blender Reference Grid"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => updateViewport({ wireframe: !viewport.wireframe })}
            className={`px-1.5 py-1 rounded-sm border flex items-center gap-1 cursor-pointer ${
              viewport.wireframe
                ? 'bg-[#4C9EFF]/15 border-[#4C9EFF]/50 text-[#4C9EFF]'
                : 'bg-[#17191E] border-[#343B46] text-[#9BA5B3]'
            }`}
            title="Toggle Mesh Wireframe"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden md:inline text-[10px]">WIRE</span>
          </button>

          <button
            onClick={resetDevice}
            className="px-2 py-1 rounded-sm bg-[#17191E] border border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0] flex items-center gap-1 cursor-pointer"
            title="Reset Model Geometry & Camera"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline text-[10px]">Reset</span>
          </button>
        </div>
      </div>

      {/* Three.js Canvas */}
      <div className="relative flex-1 min-h-0">
        <Canvas
          shadows
          gl={{ localClippingEnabled: true, antialias: true }}
          dpr={[1, 2]}
          style={{ background: '#1B2028' }}
        >
          {viewport.cameraMode === 'perspective' ? (
            <PerspectiveCamera makeDefault position={[3.6, 2.4, 3.8]} fov={42} near={0.05} far={120} />
          ) : (
            <OrthographicCamera makeDefault position={[3.6, 2.4, 3.8]} zoom={115} near={-50} far={120} />
          )}

          <CameraRig
            cameraMode={viewport.cameraMode}
            preset={viewport.cameraPreset}
            resetTrigger={viewport.cameraResetTrigger}
          />

          {/* Blender-style industrial 3-point lighting */}
          <ambientLight intensity={0.55} />
          <hemisphereLight args={['#B8D4FF', '#1F242D', 0.55]} />
          <directionalLight position={[6, 8, 6]} intensity={1.35} color="#FFFFFF" />
          <directionalLight position={[-5, -3, -4]} intensity={0.45} color="#4C9EFF" />

          {/* Blender-style dark workspace grid */}
          {viewport.showGrid && (
            <Grid
              position={[0, -2.05, 0]}
              args={[24, 24]}
              cellSize={0.5}
              cellThickness={0.6}
              cellColor="#2B313C"
              sectionSize={2.0}
              sectionThickness={1.1}
              sectionColor="#3E4756"
              fadeDistance={22}
              fadeStrength={1.2}
              infiniteGrid
            />
          )}

          {/* Active Parametric APCD Model */}
          <DeviceModelRenderer
            deviceId={deviceId}
            params={params}
            result={result}
            hiddenComponents={viewport.hiddenComponents}
            highlightedComponent={viewport.highlightedComponent}
            explodeFactor={viewport.explodeFactor}
            clippingPlanes={clippingPlanes}
            wireframe={viewport.wireframe}
            animateFlow={viewport.animateFlow}
            flowSpeed={viewport.flowSpeed}
          />

          {/* Sectional Cutaway Visual Plane */}
          {viewport.cutawayEnabled && (
            <mesh position={cutPlanePos} rotation={cutPlaneRot}>
              <planeGeometry args={[5.5, 5.5]} />
              <meshBasicMaterial
                color="#4C9EFF"
                transparent
                opacity={0.07}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}

          {/* XYZ Orientation Gizmo */}
          <GizmoHelper alignment="top-right" margin={[54, 54]}>
            <GizmoViewport
              axisColors={['#E45D62', '#26C6A0', '#4C9EFF']}
              labelColor="#E6EAF0"
            />
          </GizmoHelper>
        </Canvas>

        {/* Top-Left HUD Badge: Simulation Level + Live Efficiency */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col gap-1.5">
          <div className="bg-[#17191E]/88 backdrop-blur-sm border border-[#343B46] rounded-sm px-2.5 py-1.5 flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#9BA5B3]">
                Collection / Removal
              </div>
              <div className="text-base font-bold font-mono-tech text-[#26C6A0]">
                {result.collectionEfficiency.toFixed(2)}%
              </div>
            </div>
            <div className="h-6 w-px bg-[#343B46]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#9BA5B3]">
                Pressure Drop
              </div>
              <div className="text-sm font-semibold font-mono-tech text-[#4C9EFF]">
                {result.pressureDropPa.toFixed(0)} Pa
              </div>
            </div>
            <div className="h-6 w-px bg-[#343B46]" />
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#9BA5B3]">
                {result.specificMetric.label}
              </div>
              <div className="text-sm font-semibold font-mono-tech text-[#E6EAF0]">
                {result.specificMetric.value} {result.specificMetric.unit}
              </div>
            </div>
          </div>

          <div className="bg-[#17191E]/80 border border-[#343B46] rounded-sm px-2 py-1 text-[10px] text-[#9BA5B3] max-w-md">
            <span className="text-[#4C9EFF] font-medium">L1+L2 Mode:</span>{' '}
            Calculated engineering outputs + illustrative particle/flow trajectories (not CFD).
          </div>
        </div>

        {/* Bottom-Left Controls Help */}
        <div className="pointer-events-none absolute bottom-12 left-2.5 text-[10px] text-[#9BA5B3]/80 font-mono-tech bg-[#17191E]/75 px-2 py-0.5 rounded-sm border border-[#343B46]/70">
          LMB: ROTATE · RMB: PAN · SCROLL: ZOOM
        </div>

        {/* Bottom Viewport Workbench Toolbar: Explode · Sectional Cutaway · Flow Animation */}
        <div className="absolute bottom-2 left-2.5 right-2.5 bg-[#22262D]/95 border border-[#343B46] rounded-sm px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          {/* Exploded View Slider */}
          <div className="flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-[#4C9EFF]" />
            <span className="text-[#9BA5B3] text-[11px]">Explode</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={viewport.explodeFactor}
              onChange={(e) => updateViewport({ explodeFactor: parseFloat(e.target.value) })}
              className="blender-slider w-20"
            />
            <span className="font-mono-tech text-[10px] text-[#E6EAF0] w-8">
              {Math.round(viewport.explodeFactor * 100)}%
            </span>
          </div>

          {/* Sectional Cutaway Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => updateViewport({ cutawayEnabled: !viewport.cutawayEnabled })}
              className={`px-2 py-0.5 rounded-sm border text-[10px] font-medium flex items-center gap-1 cursor-pointer ${
                viewport.cutawayEnabled
                  ? 'bg-[#E6A23C]/20 border-[#E6A23C] text-[#E6A23C]'
                  : 'bg-[#17191E] border-[#343B46] text-[#9BA5B3] hover:text-[#E6EAF0]'
              }`}
            >
              <Scissors className="w-3 h-3" />
              Section Cut
            </button>
            {viewport.cutawayEnabled && (
              <>
                <div className="flex items-center bg-[#17191E] border border-[#343B46] rounded-sm overflow-hidden">
                  {(['x', 'y', 'z'] as const).map((ax) => (
                    <button
                      key={ax}
                      onClick={() => updateViewport({ cutawayAxis: ax })}
                      className={`px-1.5 py-0.5 text-[10px] uppercase cursor-pointer ${
                        viewport.cutawayAxis === ax
                          ? 'bg-[#E6A23C]/25 text-[#E6A23C] font-bold'
                          : 'text-[#9BA5B3]'
                      }`}
                    >
                      {ax}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={-1.8}
                  max={1.8}
                  step={0.05}
                  value={viewport.cutawayOffset}
                  onChange={(e) => updateViewport({ cutawayOffset: parseFloat(e.target.value) })}
                  className="blender-slider w-20"
                />
                <span className="font-mono-tech text-[10px] text-[#E6EAF0] w-10">
                  {viewport.cutawayOffset.toFixed(2)}m
                </span>
              </>
            )}
          </div>

          {/* Particle / Airflow Animation Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => updateViewport({ animateFlow: !viewport.animateFlow })}
              className={`px-2 py-0.5 rounded-sm border text-[10px] font-medium flex items-center gap-1 cursor-pointer ${
                viewport.animateFlow
                  ? 'bg-[#26C6A0]/15 border-[#26C6A0]/60 text-[#26C6A0]'
                  : 'bg-[#17191E] border-[#343B46] text-[#9BA5B3]'
              }`}
            >
              {viewport.animateFlow ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {viewport.animateFlow ? 'Flow Active' : 'Flow Paused'}
            </button>
            <SlidersHorizontal className="w-3 h-3 text-[#9BA5B3]" />
            <input
              type="range"
              min={0.25}
              max={2.5}
              step={0.25}
              value={viewport.flowSpeed}
              onChange={(e) => updateViewport({ flowSpeed: parseFloat(e.target.value) })}
              className="blender-slider w-14"
              title="Animation Flow Speed"
            />
            <span className="font-mono-tech text-[10px] text-[#9BA5B3]">
              {viewport.flowSpeed.toFixed(1)}x
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
