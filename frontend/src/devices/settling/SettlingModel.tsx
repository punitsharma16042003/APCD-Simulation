import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 150;

export const SettlingModel: React.FC<DeviceModelProps> = ({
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
  const L = num(params, 'chamber_length', 6.0) * 0.55;
  const W = num(params, 'chamber_width', 2.4) * 0.55;
  const H = num(params, 'chamber_height', 2.2) * 0.55;
  const nTrays = Math.max(1, Math.round(num(params, 'num_trays', 2)));

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        tray: i % Math.max(1, nTrays),
        zFrac: (((i * 47) % 100) / 100 - 0.5),
        capThresh: ((i * 73) % 100) / 100,
      })),
    [nTrays]
  );

  const effFrac = result.collectionEfficiency / 100;
  const cDust = useMemo(() => new THREE.Color('#F97316'), []);
  const cClean = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.22 * flowSpeed : 0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const trayIdx = s.tray % nTrays;
      const channelH = H / nTrays;
      const channelTop = -H / 2 + (trayIdx + 1) * channelH;
      const captured = s.capThresh < effFrac;

      const x = -L / 2 - 0.3 + u * (L + 0.6);
      const z = s.zFrac * W * 0.85;
      const y = captured
        ? channelTop - 0.08 - Math.min(1, u * 1.15) * (channelH - 0.12)
        : channelTop - channelH * 0.45 - u * channelH * 0.2;

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.85);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, captured && u > 0.75 ? cClean : cDust);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  const expTrays = explodeFactor * 0.55;
  const expHopper = explodeFactor * 0.85;

  return (
    <group>
      {!hiddenComponents.chamber && (
        <mesh>
          <boxGeometry args={[L, H, W]} />
          <meshStandardMaterial
            {...matProps({
              color: '#4C9EFF',
              highlighted: highlightedComponent === 'chamber',
              wireframe,
              clippingPlanes,
              opacity: 0.22,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.trays && nTrays > 1 && (
        <group position={[0, expTrays, 0]}>
          {Array.from({ length: nTrays - 1 }).map((_, idx) => {
            const y = -H / 2 + ((idx + 1) * H) / nTrays;
            return (
              <mesh key={idx} position={[0, y, 0]}>
                <boxGeometry args={[L * 0.94, 0.025, W * 0.96]} />
                <meshStandardMaterial
                  {...matProps({
                    color: '#94A3B8',
                    highlighted: highlightedComponent === 'trays',
                    wireframe,
                    clippingPlanes,
                    opacity: 0.8,
                    transparent: true,
                  })}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {!hiddenComponents.transitions && (
        <group>
          <mesh position={[-L / 2 - 0.35 - explodeFactor * 0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[Math.min(H, W) * 0.48, Math.min(H, W) * 0.24, 0.7, 4]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'transitions',
                wireframe,
                clippingPlanes,
                opacity: 0.42,
                transparent: true,
              })}
            />
          </mesh>
          <mesh position={[L / 2 + 0.35 + explodeFactor * 0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[Math.min(H, W) * 0.48, Math.min(H, W) * 0.24, 0.7, 4]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'transitions',
                wireframe,
                clippingPlanes,
                opacity: 0.42,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {!hiddenComponents.hoppers && (
        <group position={[0, -H / 2 - 0.35 - expHopper, 0]}>
          {[-L * 0.26, L * 0.26].map((hx, idx) => (
            <mesh key={idx} position={[hx, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
              <cylinderGeometry args={[Math.min(L * 0.28, W * 0.65), 0.12, 0.7, 4]} />
              <meshStandardMaterial
                {...matProps({
                  color: '#64748B',
                  highlighted: highlightedComponent === 'hoppers',
                  wireframe,
                  clippingPlanes,
                  opacity: 0.62,
                  transparent: true,
                })}
              />
            </mesh>
          ))}
        </group>
      )}

      {!hiddenComponents.particles && (
        <instancedMesh ref={particleRef} args={[undefined, undefined, PARTICLE_COUNT]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
};
