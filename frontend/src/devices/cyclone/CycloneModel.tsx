import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 200;

export const CycloneModel: React.FC<DeviceModelProps> = ({
  params,
  result,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const D = num(params, 'body_diameter', 0.6);
  const h = num(params, 'body_height', 1.2);
  const Hc = num(params, 'cone_height', 1.5);
  const b = num(params, 'inlet_width', 0.15);
  const a = num(params, 'inlet_height', 0.3);
  const De = num(params, 'outlet_diameter', 0.25);

  const R = D / 2;
  const Re = De / 2;
  const dustOutletR = Math.max(0.05, R * 0.24);
  const totalHeight = h + Hc;
  // Center the cyclone vertically around y = 0 for clean camera framing
  const topY = totalHeight / 2;
  const cylCenterY = topY - h / 2;
  const coneCenterY = topY - h - Hc / 2;
  const bottomY = topY - totalHeight;

  const vortexFinderLen = Math.min(h * 0.85, a * 1.35) + 0.45;
  const vortexFinderTopY = topY + 0.45;
  const vortexFinderCenterY = vortexFinderTopY - vortexFinderLen / 2;

  const hopperH = Math.max(0.45, D * 0.85);
  const hopperCenterY = bottomY - hopperH / 2;

  const inletLen = Math.max(0.55, D * 1.15);
  const inletCenterX = -R + b / 2;
  const inletCenterY = topY - a / 2 - 0.03;
  const inletCenterZ = inletLen / 2 + R * 0.35;

  // Exploded offsets
  const expTop = explodeFactor * 0.85;
  const expInlet = explodeFactor * 0.9;
  const expCone = explodeFactor * 0.55;
  const expHopper = explodeFactor * 1.25;

  // Helical streamline curves (illustrative Level 2 vortex visualization)
  const { outerCurve, innerCurve } = useMemo(() => {
    const outerPts: THREE.Vector3[] = [];
    const turns = 3.5;
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      const y = topY - 0.1 - t * (totalHeight - 0.2);
      // Radius tapers once below cylinder
      const coneProgress = Math.max(0, (topY - h - y) / Math.max(0.1, Hc));
      const rLocal = (R * 0.86) * (1 - coneProgress) + (dustOutletR * 1.15) * coneProgress;
      outerPts.push(new THREE.Vector3(Math.cos(angle) * rLocal, y, Math.sin(angle) * rLocal));
    }

    const innerPts: THREE.Vector3[] = [];
    const innerSteps = 60;
    for (let i = 0; i <= innerSteps; i++) {
      const t = i / innerSteps;
      const angle = t * 2.4 * Math.PI * 2;
      const y = bottomY + 0.2 + t * (totalHeight + 0.35);
      const rLocal = Re * 0.45;
      innerPts.push(new THREE.Vector3(Math.cos(angle) * rLocal, y, Math.sin(angle) * rLocal));
    }

    return {
      outerCurve: new THREE.CatmullRomCurve3(outerPts),
      innerCurve: new THREE.CatmullRomCurve3(innerPts),
    };
  }, [R, Re, dustOutletR, h, Hc, topY, bottomY, totalHeight]);

  const outerTubeGeo = useMemo(
    () => new THREE.TubeGeometry(outerCurve, 80, 0.009, 6, false),
    [outerCurve]
  );
  const innerTubeGeo = useMemo(
    () => new THREE.TubeGeometry(innerCurve, 56, 0.011, 6, false),
    [innerCurve]
  );

  // Instanced particles
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particleSeeds = useMemo(() => {
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      phase: (i / PARTICLE_COUNT),
      radialJitter: ((i * 37) % 100) / 100,
      capturedThreshold: ((i * 73) % 100) / 100, // compared with efficiency/100
      size: 0.012 + (((i * 19) % 100) / 100) * 0.012,
    }));
  }, []);

  const effFrac = result.collectionEfficiency / 100;
  const inletVel = Number(result.intermediateValues.inlet_velocity?.value ?? 18);
  const simSpeedFactor = Math.min(2.4, Math.max(0.45, inletVel / 18));

  const colorDust = useMemo(() => new THREE.Color('#F97316'), []);
  const colorCaptured = useMemo(() => new THREE.Color('#E6A23C'), []);
  const colorClean = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!meshRef.current || hiddenComponents.particles) return;
    const tBase = state.clock.elapsedTime * (animateFlow ? 0.22 * flowSpeed * simSpeedFactor : 0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = particleSeeds[i];
      const u = (s.phase + tBase) % 1;
      const isCaptured = s.capturedThreshold < effFrac;

      let x = 0;
      let y = 0;
      let z = 0;
      let scale = s.size;

      if (u < 0.16) {
        // Entering tangential inlet duct
        const p = u / 0.16;
        x = inletCenterX + (s.radialJitter - 0.5) * b * 0.65;
        y = inletCenterY + (s.capturedThreshold - 0.5) * a * 0.65;
        z = inletCenterZ + inletLen / 2 - p * (inletLen * 0.9);
        meshRef.current.setColorAt(i, colorDust);
      } else if (isCaptured) {
        // Swirling outer vortex downward -> into hopper
        const p = (u - 0.16) / 0.84;
        if (p < 0.82) {
          const v = p / 0.82;
          const angle = Math.PI + v * 3.8 * Math.PI * 2;
          y = topY - a / 2 - v * (totalHeight - a / 2);
          const coneProgress = Math.max(0, (topY - h - y) / Math.max(0.1, Hc));
          const rWall =
            (R * (0.82 + 0.12 * s.radialJitter)) * (1 - coneProgress) +
            (dustOutletR * 0.9) * coneProgress;
          x = Math.cos(angle) * rWall;
          z = Math.sin(angle) * rWall;
          meshRef.current.setColorAt(i, colorDust);
        } else {
          // Falling inside hopper
          const hp = (p - 0.82) / 0.18;
          const angle = hp * 2.0;
          const rHop = dustOutletR * 0.55 * (1 - hp * 0.5);
          x = Math.cos(angle) * rHop;
          z = Math.sin(angle) * rHop;
          y = bottomY - hp * hopperH * 0.8 - expHopper;
          scale *= 1 - hp * 0.35;
          meshRef.current.setColorAt(i, colorCaptured);
        }
      } else {
        // Escaping fine particle: brief swirl then entrained up inner vortex finder
        const p = (u - 0.16) / 0.84;
        if (p < 0.42) {
          const v = p / 0.42;
          const angle = Math.PI + v * 1.6 * Math.PI * 2;
          const rWall = R * (0.72 - 0.45 * v);
          y = topY - a / 2 - v * (h * 0.85);
          x = Math.cos(angle) * rWall;
          z = Math.sin(angle) * rWall;
          meshRef.current.setColorAt(i, colorDust);
        } else {
          const up = (p - 0.42) / 0.58;
          const angle = up * 2.2 * Math.PI * 2;
          const rCore = Re * (0.45 * s.radialJitter + 0.15);
          y = topY - h * 0.85 + up * (h * 0.85 + 0.65) + expTop;
          x = Math.cos(angle) * rCore;
          z = Math.sin(angle) * rCore;
          meshRef.current.setColorAt(i, colorClean);
        }
      }

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(scale * 22);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Cylindrical Body */}
      {!hiddenComponents.body && (
        <group position={[0, cylCenterY, 0]}>
          <mesh>
            <cylinderGeometry args={[R, R, h, 48, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#4C9EFF',
                highlighted: highlightedComponent === 'body',
                wireframe,
                clippingPlanes,
                opacity: 0.32,
                transparent: true,
                roughness: 0.25,
                metalness: 0.7,
              })}
            />
          </mesh>
          {/* Top cover plate with hole rim */}
          <mesh position={[0, h / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Re, R, 48]} />
            <meshStandardMaterial
              {...matProps({
                color: '#60A5FA',
                highlighted: highlightedComponent === 'body',
                wireframe,
                clippingPlanes,
                opacity: 0.68,
                transparent: true,
              })}
            />
          </mesh>
          {/* Structural Flange Ring */}
          <mesh position={[0, -h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R + 0.025, 0.02, 10, 48]} />
            <meshStandardMaterial
              {...matProps({
                color: '#94A3B8',
                highlighted: highlightedComponent === 'body',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Conical Section */}
      {!hiddenComponents.cone && (
        <group position={[0, coneCenterY - expCone, 0]}>
          <mesh>
            <cylinderGeometry args={[R, dustOutletR, Hc, 48, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#3B7DD8',
                highlighted: highlightedComponent === 'cone',
                wireframe,
                clippingPlanes,
                opacity: 0.36,
                transparent: true,
                roughness: 0.28,
                metalness: 0.7,
              })}
            />
          </mesh>
          <mesh position={[0, -Hc / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[dustOutletR + 0.02, 0.016, 10, 32]} />
            <meshStandardMaterial
              {...matProps({
                color: '#94A3B8',
                highlighted: highlightedComponent === 'cone',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Tangential Rectangular Inlet */}
      {!hiddenComponents.inlet && (
        <group position={[inletCenterX - expInlet, inletCenterY, inletCenterZ]}>
          <mesh>
            <boxGeometry args={[b, a, inletLen]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'inlet',
                wireframe,
                clippingPlanes,
                opacity: 0.52,
                transparent: true,
              })}
            />
          </mesh>
          {/* Inlet Flange Collar */}
          <mesh position={[0, 0, inletLen / 2]}>
            <boxGeometry args={[b + 0.07, a + 0.07, 0.03]} />
            <meshStandardMaterial
              {...matProps({
                color: '#94A3B8',
                highlighted: highlightedComponent === 'inlet',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Vortex Finder (Clean Gas Outlet) */}
      {!hiddenComponents.vortex_finder && (
        <group position={[0, vortexFinderCenterY + expTop, 0]}>
          <mesh>
            <cylinderGeometry args={[Re, Re, vortexFinderLen, 40, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#E6A23C',
                highlighted: highlightedComponent === 'vortex_finder',
                wireframe,
                clippingPlanes,
                opacity: 0.72,
                transparent: true,
              })}
            />
          </mesh>
          {/* Top outlet flange */}
          <mesh position={[0, vortexFinderLen / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[Re + 0.02, 0.018, 10, 40]} />
            <meshStandardMaterial
              {...matProps({
                color: '#CBD5E1',
                highlighted: highlightedComponent === 'vortex_finder',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Dust Hopper & Rotary Discharge */}
      {!hiddenComponents.hopper && (
        <group position={[0, hopperCenterY - expHopper, 0]}>
          <mesh>
            <cylinderGeometry args={[dustOutletR * 1.9, dustOutletR * 0.7, hopperH, 32]} />
            <meshStandardMaterial
              {...matProps({
                color: '#64748B',
                highlighted: highlightedComponent === 'hopper',
                wireframe,
                clippingPlanes,
                opacity: 0.65,
                transparent: true,
              })}
            />
          </mesh>
          {/* Rotary Airlock Valve block */}
          <mesh position={[0, -hopperH / 2 - 0.09, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[dustOutletR * 0.9, dustOutletR * 0.9, dustOutletR * 2.1, 20]} />
            <meshStandardMaterial
              {...matProps({
                color: '#475569',
                highlighted: highlightedComponent === 'hopper',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Illustrative Level 2 Vortex Streamlines & Particles */}
      {!hiddenComponents.particles && (
        <group>
          <mesh geometry={outerTubeGeo}>
            <meshBasicMaterial color="#F97316" transparent opacity={0.35} />
          </mesh>
          <mesh geometry={innerTubeGeo}>
            <meshBasicMaterial color="#26C6A0" transparent opacity={0.45} />
          </mesh>
          <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshBasicMaterial toneMapped={false} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
};
