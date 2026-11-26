import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 140;

export const CarbonAdsorberModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const D = num(params, 'vessel_diameter', 2.0) * 0.65;
  const Hb = num(params, 'bed_depth', 1.0) * 0.8;
  const R = D / 2;
  const totalH = Hb + 1.3;

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        rFrac: Math.sqrt(((i * 59) % 100) / 100) * 0.88,
        ang: ((i * 137.5) % 360) * (Math.PI / 180),
      })),
    []
  );

  const cVoc = useMemo(() => new THREE.Color('#A855F7'), []);
  const cClean = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.22 * flowSpeed : 0);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const r = R * s.rFrac;
      const x = Math.cos(s.ang) * r;
      const z = Math.sin(s.ang) * r;
      const y = totalH / 2 - u * totalH; // downward flow through carbon bed
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(u > 0.55 ? 0.55 : 0.85);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, u > 0.5 ? cClean : cVoc);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {!hiddenComponents.vessel && (
        <mesh>
          <cylinderGeometry args={[R, R, totalH, 40, 1, true]} />
          <meshStandardMaterial
            {...matProps({
              color: '#4C9EFF',
              highlighted: highlightedComponent === 'vessel',
              wireframe,
              clippingPlanes,
              opacity: 0.25,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.carbon_bed && (
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[R * 0.96, R * 0.96, Hb, 36]} />
          <meshStandardMaterial
            {...matProps({
              color: '#334155',
              highlighted: highlightedComponent === 'carbon_bed',
              wireframe,
              clippingPlanes,
              opacity: 0.82,
              transparent: true,
              roughness: 0.85,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.support_grid && (
        <mesh position={[0, -Hb / 2 - 0.04 - explodeFactor * 0.45, 0]}>
          <cylinderGeometry args={[R * 0.97, R * 0.97, 0.06, 36]} />
          <meshStandardMaterial
            {...matProps({
              color: '#94A3B8',
              highlighted: highlightedComponent === 'support_grid',
              wireframe,
              clippingPlanes,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.plenums && (
        <group>
          <mesh position={[0, totalH / 2 + 0.15 + explodeFactor * 0.65, 0]}>
            <cylinderGeometry args={[R * 0.35, R, 0.32, 36]} />
            <meshStandardMaterial
              {...matProps({
                color: '#A855F7',
                highlighted: highlightedComponent === 'plenums',
                wireframe,
                clippingPlanes,
                opacity: 0.45,
                transparent: true,
              })}
            />
          </mesh>
          <mesh position={[0, -totalH / 2 - 0.15 - explodeFactor * 0.65, 0]}>
            <cylinderGeometry args={[R, R * 0.35, 0.32, 36]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'plenums',
                wireframe,
                clippingPlanes,
                opacity: 0.45,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {!hiddenComponents.particles && (
        <instancedMesh ref={particleRef} args={[undefined, undefined, PARTICLE_COUNT]}>
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
};
