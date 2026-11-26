import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 180;

export const FgdModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const D = num(params, 'tower_diameter', 4.5) * 0.35;
  const Hs = num(params, 'spray_zone_height', 9.0) * 0.28;
  const R = D / 2;
  const sumpH = 0.85;
  const totalH = Hs + 1.2;

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        rFrac: Math.sqrt(((i * 31) % 100) / 100) * 0.86,
        ang: ((i * 137.5) % 360) * (Math.PI / 180),
        isSlurry: i % 2 === 0,
      })),
    []
  );

  const cSo2 = useMemo(() => new THREE.Color('#FACC15'), []);
  const cClean = useMemo(() => new THREE.Color('#26C6A0'), []);
  const cSlurry = useMemo(() => new THREE.Color('#38BDF8'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.24 * flowSpeed : 0);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const r = R * s.rFrac;
      const x = Math.cos(s.ang) * r;
      const z = Math.sin(s.ang) * r;
      const y = s.isSlurry
        ? Hs * 0.45 - u * (Hs * 0.95)
        : -Hs * 0.45 + u * (Hs + 0.65);

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(s.isSlurry ? 0.72 : 0.85);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, s.isSlurry ? cSlurry : u > 0.62 ? cClean : cSo2);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {!hiddenComponents.tower && (
        <group>
          <mesh>
            <cylinderGeometry args={[R, R, totalH, 40, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#4C9EFF',
                highlighted: highlightedComponent === 'tower',
                wireframe,
                clippingPlanes,
                opacity: 0.24,
                transparent: true,
              })}
            />
          </mesh>
          <mesh position={[-R - 0.3, -Hs * 0.4, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[R * 0.32, R * 0.32, 0.6, 20]} />
            <meshStandardMaterial
              {...matProps({
                color: '#FACC15',
                highlighted: highlightedComponent === 'tower',
                wireframe,
                clippingPlanes,
                opacity: 0.55,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {!hiddenComponents.sprays && (
        <group>
          {[-Hs * 0.15, Hs * 0.12, Hs * 0.38].map((sy, idx) => (
            <group key={idx} position={[0, sy + explodeFactor * 0.15 * (idx + 1), 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[R * 0.65, 0.028, 10, 28]} />
                <meshStandardMaterial
                  {...matProps({
                    color: '#38BDF8',
                    highlighted: highlightedComponent === 'sprays',
                    wireframe,
                    clippingPlanes,
                  })}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {!hiddenComponents.sump && (
        <mesh position={[0, -totalH / 2 - sumpH / 2 - explodeFactor * 0.7, 0]}>
          <cylinderGeometry args={[R * 1.05, R * 1.05, sumpH, 36]} />
          <meshStandardMaterial
            {...matProps({
              color: '#26C6A0',
              highlighted: highlightedComponent === 'sump',
              wireframe,
              clippingPlanes,
              opacity: 0.62,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.demister && (
        <mesh position={[0, totalH / 2 - 0.18 + explodeFactor * 0.65, 0]}>
          <cylinderGeometry args={[R * 0.94, R * 0.94, 0.14, 32]} />
          <meshStandardMaterial
            {...matProps({
              color: '#94A3B8',
              highlighted: highlightedComponent === 'demister',
              wireframe,
              clippingPlanes,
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
