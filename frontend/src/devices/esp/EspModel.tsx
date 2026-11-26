import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 180;

export const EspModel: React.FC<DeviceModelProps> = ({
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
  const H = num(params, 'plate_height', 4.5);
  const L = num(params, 'plate_length', 5.0);
  const Np = Math.min(24, Math.max(4, Math.round(num(params, 'num_plates', 10))));
  const s = num(params, 'plate_spacing', 0.3);
  const V = num(params, 'applied_voltage', 50);

  // Scale down large utility ESP slightly for comfortable viewport units while keeping exact aspect ratio
  const scale = 0.55;
  const H_s = H * scale;
  const L_s = L * scale;
  const s_s = s * scale;

  const totalWidth = (Np - 1) * s_s + 0.5;
  const hopperH = Math.max(0.65, H_s * 0.45);
  const eField = Number(result.secondaryMetric?.value ?? 3.33);
  const coronaIntensity = Math.min(1.5, Math.max(0.2, (V - 18) / 45));

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        lane: i % Math.max(1, Np - 1),
        yFrac: (((i * 53) % 100) / 100 - 0.5),
        side: i % 2 === 0 ? 1 : -1,
        captureThresh: ((i * 71) % 100) / 100,
      })),
    [Np]
  );

  const effFrac = result.collectionEfficiency / 100;
  const cIn = useMemo(() => new THREE.Color('#F97316'), []);
  const cIon = useMemo(() => new THREE.Color('#38BDF8'), []);
  const cCap = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.25 * flowSpeed : 0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const pSeed = seeds[i];
      const u = (pSeed.phase + t) % 1;
      const laneIdx = pSeed.lane % Math.max(1, Np - 1);
      const laneCenterZ = (laneIdx - (Np - 2) / 2) * s_s;
      const captured = pSeed.captureThresh < effFrac;

      const xStart = -L_s * 0.65;
      const xEnd = L_s * 0.65;
      const x = xStart + u * (xEnd - xStart);
      const y = pSeed.yFrac * (H_s * 0.82);

      let z = laneCenterZ;
      if (captured && u > 0.15) {
        const drift = Math.min(1, (u - 0.15) / (0.35 + 0.35 * pSeed.captureThresh));
        z = laneCenterZ + pSeed.side * (s_s * 0.46) * drift;
        particleRef.current.setColorAt(i, drift > 0.9 ? cCap : cIon);
      } else {
        z = laneCenterZ + pSeed.side * (s_s * 0.15) * Math.sin(u * 8);
        particleRef.current.setColorAt(i, u < 0.2 ? cIn : cIon);
      }

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(0.85);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  const expPlates = explodeFactor * 0.6;
  const expWires = explodeFactor * 1.1;
  const expHopper = explodeFactor * 0.85;

  return (
    <group>
      {/* ESP Outer Casing & Flared Diffusers */}
      {!hiddenComponents.casing && (
        <group>
          <mesh>
            <boxGeometry args={[L_s + 0.35, H_s + 0.35, totalWidth]} />
            <meshStandardMaterial
              {...matProps({
                color: '#4C9EFF',
                highlighted: highlightedComponent === 'casing',
                wireframe,
                clippingPlanes,
                opacity: 0.18,
                transparent: true,
              })}
            />
          </mesh>
          {/* Inlet & Outlet Transition Cones */}
          <mesh position={[-L_s / 2 - 0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[Math.min(H_s, totalWidth) * 0.42, Math.min(H_s, totalWidth) * 0.22, 0.75, 4]} />
            <meshStandardMaterial
              {...matProps({
                color: '#3B7DD8',
                highlighted: highlightedComponent === 'casing',
                wireframe,
                clippingPlanes,
                opacity: 0.38,
                transparent: true,
              })}
            />
          </mesh>
          <mesh position={[L_s / 2 + 0.55, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[Math.min(H_s, totalWidth) * 0.42, Math.min(H_s, totalWidth) * 0.22, 0.75, 4]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'casing',
                wireframe,
                clippingPlanes,
                opacity: 0.38,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Grounded Collection Plates */}
      {!hiddenComponents.plates && (
        <group position={[0, expPlates * 0.2, 0]}>
          {Array.from({ length: Np }).map((_, idx) => {
            const z = (idx - (Np - 1) / 2) * s_s;
            return (
              <mesh key={idx} position={[0, 0, z]}>
                <boxGeometry args={[L_s, H_s, 0.02]} />
                <meshStandardMaterial
                  {...matProps({
                    color: '#94A3B8',
                    highlighted: highlightedComponent === 'plates',
                    wireframe,
                    clippingPlanes,
                    opacity: 0.78,
                    transparent: true,
                    metalness: 0.75,
                  })}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Discharge Electrodes (Corona Wires) */}
      {!hiddenComponents.electrodes && (
        <group position={[0, expWires, 0]}>
          {Array.from({ length: Np - 1 }).map((_, laneIdx) => {
            const z = (laneIdx - (Np - 2) / 2) * s_s;
            const numWires = Math.max(3, Math.round(L_s / 0.45));
            return (
              <group key={laneIdx} position={[0, 0, z]}>
                {/* Top HV Bus Frame */}
                <mesh position={[0, H_s / 2 + 0.06, 0]}>
                  <boxGeometry args={[L_s * 0.92, 0.03, 0.03]} />
                  <meshStandardMaterial
                    {...matProps({
                      color: '#E6A23C',
                      highlighted: highlightedComponent === 'electrodes',
                      wireframe,
                      clippingPlanes,
                    })}
                  />
                </mesh>
                {Array.from({ length: numWires }).map((__, wIdx) => {
                  const wx = ((wIdx + 0.5) / numWires - 0.5) * L_s * 0.9;
                  return (
                    <mesh key={wIdx} position={[wx, 0, 0]}>
                      <cylinderGeometry args={[0.008, 0.008, H_s * 0.98, 6]} />
                      <meshStandardMaterial
                        color={eField > 4.8 ? '#EF4444' : '#FACC15'}
                        emissive={eField > 4.8 ? '#EF4444' : '#38BDF8'}
                        emissiveIntensity={coronaIntensity}
                        clippingPlanes={clippingPlanes}
                      />
                    </mesh>
                  );
                })}
              </group>
            );
          })}
        </group>
      )}

      {/* Bottom Ash Hoppers */}
      {!hiddenComponents.hoppers && (
        <group position={[0, -H_s / 2 - hopperH / 2 - expHopper, 0]}>
          {[-L_s * 0.25, L_s * 0.25].map((hx, idx) => (
            <mesh key={idx} position={[hx, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
              <cylinderGeometry args={[Math.min(L_s * 0.34, totalWidth * 0.65), 0.14, hopperH, 4]} />
              <meshStandardMaterial
                {...matProps({
                  color: '#64748B',
                  highlighted: highlightedComponent === 'hoppers',
                  wireframe,
                  clippingPlanes,
                  opacity: 0.65,
                  transparent: true,
                })}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Ionized Particles */}
      {!hiddenComponents.particles && (
        <instancedMesh ref={particleRef} args={[undefined, undefined, PARTICLE_COUNT]}>
          <sphereGeometry args={[0.028, 8, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
};
