import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 170;

export const PackedBedModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const D = num(params, 'tower_diameter', 1.6) * 0.65;
  const Z = num(params, 'packing_height', 3.5) * 0.55;
  const R = D / 2;
  const totalH = Z + 1.6;
  const sumpH = 0.65;

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        rFrac: Math.sqrt(((i * 37) % 100) / 100) * 0.85,
        ang: ((i * 137.5) % 360) * (Math.PI / 180),
        isLiquid: i % 2 === 0,
      })),
    []
  );

  const cGasIn = useMemo(() => new THREE.Color('#F97316'), []);
  const cGasOut = useMemo(() => new THREE.Color('#26C6A0'), []);
  const cLiquid = useMemo(() => new THREE.Color('#38BDF8'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.24 * flowSpeed : 0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const r = R * s.rFrac;
      const x = Math.cos(s.ang) * r;
      const z = Math.sin(s.ang) * r;
      const y = s.isLiquid
        ? Z / 2 + 0.35 - u * (Z + 0.7) // liquid falling downward
        : -Z / 2 - 0.35 + u * (Z + 0.9); // gas rising upward

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(s.isLiquid ? 0.65 : 0.85);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, s.isLiquid ? cLiquid : u > 0.6 ? cGasOut : cGasIn);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Column Shell */}
      {!hiddenComponents.column && (
        <group>
          <mesh>
            <cylinderGeometry args={[R, R, totalH, 40, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#4C9EFF',
                highlighted: highlightedComponent === 'column',
                wireframe,
                clippingPlanes,
                opacity: 0.26,
                transparent: true,
              })}
            />
          </mesh>
          {/* Side gas inlet & top outlet */}
          <mesh position={[-R - 0.25, -Z / 2 - 0.35, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[R * 0.32, R * 0.32, 0.55, 20]} />
            <meshStandardMaterial
              {...matProps({
                color: '#E6A23C',
                highlighted: highlightedComponent === 'column',
                wireframe,
                clippingPlanes,
                opacity: 0.6,
                transparent: true,
              })}
            />
          </mesh>
          <mesh position={[0, totalH / 2 + 0.25 + explodeFactor * 0.7, 0]}>
            <cylinderGeometry args={[R * 0.42, R * 0.65, 0.5, 28]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'column',
                wireframe,
                clippingPlanes,
                opacity: 0.5,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Packing Bed */}
      {!hiddenComponents.packing && (
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[R * 0.96, R * 0.96, Z, 32]} />
          <meshStandardMaterial
            {...matProps({
              color: '#26C6A0',
              highlighted: highlightedComponent === 'packing',
              wireframe: wireframe || true,
              clippingPlanes,
              opacity: 0.45,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Liquid Spray Distributor */}
      {!hiddenComponents.distributor && (
        <group position={[0, Z / 2 + 0.3 + explodeFactor * 0.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R * 0.62, 0.03, 10, 28]} />
            <meshStandardMaterial
              {...matProps({
                color: '#38BDF8',
                highlighted: highlightedComponent === 'distributor',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Demister Pad */}
      {!hiddenComponents.demister && (
        <mesh position={[0, totalH / 2 - 0.25 + explodeFactor * 0.6, 0]}>
          <cylinderGeometry args={[R * 0.95, R * 0.95, 0.14, 28]} />
          <meshStandardMaterial
            {...matProps({
              color: '#94A3B8',
              highlighted: highlightedComponent === 'demister',
              wireframe,
              clippingPlanes,
              opacity: 0.72,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Bottom Sump */}
      {!hiddenComponents.sump && (
        <mesh position={[0, -totalH / 2 - sumpH / 2 - explodeFactor * 0.6, 0]}>
          <cylinderGeometry args={[R, R * 0.95, sumpH, 36]} />
          <meshStandardMaterial
            {...matProps({
              color: '#334155',
              highlighted: highlightedComponent === 'sump',
              wireframe,
              clippingPlanes,
              opacity: 0.7,
              transparent: true,
            })}
          />
        </mesh>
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
