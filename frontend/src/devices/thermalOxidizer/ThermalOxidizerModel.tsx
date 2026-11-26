import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 160;

export const ThermalOxidizerModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const D = num(params, 'chamber_diameter', 1.6) * 0.65;
  const L = num(params, 'chamber_length', 5.0) * 0.52;
  const Tcomb = num(params, 'combustion_temp', 820);
  const R = D / 2;

  const flameIntensity = Math.min(1.6, Math.max(0.4, (Tcomb - 550) / 350));

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        rFrac: Math.sqrt(((i * 37) % 100) / 100) * 0.78,
        ang: ((i * 137.5) % 360) * (Math.PI / 180),
      })),
    []
  );

  const cVoc = useMemo(() => new THREE.Color('#A855F7'), []);
  const cFlame = useMemo(() => new THREE.Color('#F97316'), []);
  const cClean = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.28 * flowSpeed : 0);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const swirl = s.ang + u * 8.0;
      const r = R * s.rFrac;
      const x = -L / 2 + u * L;
      const y = Math.cos(swirl) * r;
      const z = Math.sin(swirl) * r;
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(u < 0.6 ? 0.9 : 0.65);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, u < 0.22 ? cVoc : u < 0.62 ? cFlame : cClean);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Refractory Combustion Chamber */}
      {!hiddenComponents.chamber && (
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R, R, L, 40, 1, true]} />
          <meshStandardMaterial
            {...matProps({
              color: '#4C9EFF',
              highlighted: highlightedComponent === 'chamber',
              wireframe,
              clippingPlanes,
              opacity: 0.28,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Burner & Flame Core */}
      {!hiddenComponents.burner && (
        <group position={[-L / 2 - 0.15 - explodeFactor * 0.65, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[R * 0.45, R * 0.55, 0.45, 24]} />
            <meshStandardMaterial
              {...matProps({
                color: '#64748B',
                highlighted: highlightedComponent === 'burner',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
          <mesh position={[0.45, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[R * 0.42, 0.85, 24]} />
            <meshStandardMaterial
              color="#F97316"
              emissive="#EF4444"
              emissiveIntensity={flameIntensity}
              transparent
              opacity={0.75}
              clippingPlanes={clippingPlanes}
            />
          </mesh>
        </group>
      )}

      {/* Recuperator Heat Exchanger */}
      {!hiddenComponents.heat_exchanger && (
        <mesh position={[L / 2 + 0.35 + explodeFactor * 0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R * 0.85, R * 0.85, 0.65, 28]} />
          <meshStandardMaterial
            {...matProps({
              color: '#26C6A0',
              highlighted: highlightedComponent === 'heat_exchanger',
              wireframe,
              clippingPlanes,
              opacity: 0.52,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Stack */}
      {!hiddenComponents.stack && (
        <mesh position={[L / 2 + 0.5 + explodeFactor * 0.85, R + 0.45, 0]}>
          <cylinderGeometry args={[R * 0.35, R * 0.42, 1.1, 24]} />
          <meshStandardMaterial
            {...matProps({
              color: '#64748B',
              highlighted: highlightedComponent === 'stack',
              wireframe,
              clippingPlanes,
              opacity: 0.62,
              transparent: true,
            })}
          />
        </mesh>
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
