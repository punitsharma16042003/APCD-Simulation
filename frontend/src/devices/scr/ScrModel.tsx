import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 160;

export const ScrModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const Vcat = num(params, 'catalyst_volume', 8.5);
  const W = num(params, 'reactor_width', 3.0) * 0.55;
  const layers = Math.max(1, Math.round(num(params, 'catalyst_layers', 2)));
  const bedTotalH = Math.min(2.2, Math.max(0.5, (Vcat / (num(params, 'reactor_width', 3.0) ** 2)) * 0.9));
  const reactorH = bedTotalH + 1.6;

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        xFrac: (((i * 41) % 100) / 100 - 0.5) * 0.85,
        zFrac: (((i * 67) % 100) / 100 - 0.5) * 0.85,
      })),
    []
  );

  const cNox = useMemo(() => new THREE.Color('#F97316'), []);
  const cNh3 = useMemo(() => new THREE.Color('#26C6A0'), []);
  const cN2 = useMemo(() => new THREE.Color('#38BDF8'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.24 * flowSpeed : 0);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      const x = s.xFrac * W;
      const z = s.zFrac * W;
      const y = reactorH / 2 - u * reactorH; // top-down flow across catalyst layers
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.8);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
      particleRef.current.setColorAt(i, u < 0.28 ? cNox : u < 0.45 ? cNh3 : cN2);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  const layerThick = bedTotalH / Math.max(1, layers * 1.45);

  return (
    <group>
      {!hiddenComponents.housing && (
        <mesh>
          <boxGeometry args={[W, reactorH, W]} />
          <meshStandardMaterial
            {...matProps({
              color: '#4C9EFF',
              highlighted: highlightedComponent === 'housing',
              wireframe,
              clippingPlanes,
              opacity: 0.22,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.aig && (
        <group position={[0, reactorH / 2 - 0.25 + explodeFactor * 0.55, 0]}>
          {[-W * 0.28, 0, W * 0.28].map((pz, idx) => (
            <mesh key={idx} position={[0, 0, pz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, W * 0.92, 12]} />
              <meshStandardMaterial
                {...matProps({
                  color: '#26C6A0',
                  highlighted: highlightedComponent === 'aig',
                  wireframe,
                  clippingPlanes,
                })}
              />
            </mesh>
          ))}
        </group>
      )}

      {!hiddenComponents.straightener && (
        <mesh position={[0, reactorH / 2 - 0.45 + explodeFactor * 0.35, 0]}>
          <boxGeometry args={[W * 0.95, 0.06, W * 0.95]} />
          <meshStandardMaterial
            {...matProps({
              color: '#94A3B8',
              highlighted: highlightedComponent === 'straightener',
              wireframe: true,
              clippingPlanes,
            })}
          />
        </mesh>
      )}

      {!hiddenComponents.catalyst && (
        <group>
          {Array.from({ length: layers }).map((_, idx) => {
            const y = 0.2 - idx * (layerThick * 1.55) - explodeFactor * 0.25 * idx;
            return (
              <mesh key={idx} position={[0, y, 0]}>
                <boxGeometry args={[W * 0.92, layerThick, W * 0.92]} />
                <meshStandardMaterial
                  {...matProps({
                    color: '#E6A23C',
                    highlighted: highlightedComponent === 'catalyst',
                    wireframe,
                    clippingPlanes,
                    opacity: 0.78,
                    transparent: true,
                  })}
                />
              </mesh>
            );
          })}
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
