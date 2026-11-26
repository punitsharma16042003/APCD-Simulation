import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 160;

export const BaghouseModel: React.FC<DeviceModelProps> = ({
  params,
  hiddenComponents,
  highlightedComponent,
  explodeFactor,
  clippingPlanes,
  wireframe,
  animateFlow,
  flowSpeed,
}) => {
  const nBags = Math.min(80, Math.max(4, Math.round(num(params, 'num_bags', 24))));
  const db = num(params, 'bag_diameter', 0.15);
  const lb = num(params, 'bag_length', 3.0);
  const cleanInt = num(params, 'cleaning_interval', 12);

  // Arrange bags into rectangular grid
  const cols = Math.max(2, Math.ceil(Math.sqrt(nBags * 1.3)));
  const rows = Math.max(2, Math.ceil(nBags / cols));
  const pitch = db * 1.85;
  const housingW = cols * pitch + 0.45;
  const housingD = rows * pitch + 0.45;
  const plenumH = 0.65;
  const chamberH = lb + 0.55;
  const hopperH = Math.max(0.8, Math.min(housingW, housingD) * 0.75);

  const bagPositions = useMemo(() => {
    const pts: Array<[number, number, number]> = [];
    let count = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (count >= nBags) break;
        const x = (c - (cols - 1) / 2) * pitch;
        const z = (r - (rows - 1) / 2) * pitch;
        pts.push([x, -0.15, z]);
        count++;
      }
    }
    return pts;
  }, [nBags, rows, cols, pitch]);

  const pulseRef = useRef<THREE.Mesh>(null);
  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        xRand: (((i * 41) % 100) / 100 - 0.5),
        zRand: (((i * 67) % 100) / 100 - 0.5),
        bagIdx: i % Math.max(1, nBags),
      })),
    [nBags]
  );

  const cDirty = useMemo(() => new THREE.Color('#F97316'), []);
  const cClean = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // Pulse-jet periodic flash along a row of bags
    if (pulseRef.current && animateFlow && !hiddenComponents.particles) {
      const cycleSec = Math.max(2.0, cleanInt * 0.35); // visual cadence scaled from cleaning interval
      const mod = (t * flowSpeed) % cycleSec;
      const activeRow = Math.floor(((t * flowSpeed) / cycleSec) % rows);
      const rowZ = (activeRow - (rows - 1) / 2) * pitch;
      const isPulsing = mod < 0.45;
      pulseRef.current.visible = isPulsing;
      pulseRef.current.position.set(0, chamberH / 2 - lb * 0.25, rowZ);
      const s = isPulsing ? 0.9 + (mod / 0.45) * 0.4 : 0.1;
      pulseRef.current.scale.set(1, s, 1);
    }

    if (particleRef.current && !hiddenComponents.particles) {
      const tFlow = t * (animateFlow ? 0.24 * flowSpeed : 0);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const s = seeds[i];
        const u = (s.phase + tFlow) % 1;
        const targetBag = bagPositions[s.bagIdx % bagPositions.length] ?? [0, 0, 0];

        if (u < 0.3) {
          // Entering dirty lower inlet & rising into bag chamber
          const p = u / 0.3;
          const x = -housingW * 0.65 + p * (housingW * 0.65 + targetBag[0]);
          const y = -chamberH * 0.35 + p * (chamberH * 0.15);
          const z = targetBag[2] + s.zRand * 0.25;
          dummy.position.set(x, y, z);
          dummy.scale.setScalar(0.95);
          particleRef.current.setColorAt(i, cDirty);
        } else if (u < 0.72) {
          // Filtering through bag wall -> upward inside bag
          const p = (u - 0.3) / 0.42;
          const x = targetBag[0] + s.xRand * db * 0.45 * (1 - p);
          const z = targetBag[2] + s.zRand * db * 0.45 * (1 - p);
          const y = -chamberH * 0.2 + p * (lb * 0.85);
          dummy.position.set(x, y, z);
          dummy.scale.setScalar(0.7);
          particleRef.current.setColorAt(i, p > 0.45 ? cClean : cDirty);
        } else {
          // Clean gas exiting upper plenum
          const p = (u - 0.72) / 0.28;
          const x = targetBag[0] + p * (housingW * 0.68 - targetBag[0]);
          const y = chamberH / 2 + plenumH * 0.45 + explodeFactor * 0.85;
          const z = targetBag[2] * (1 - p * 0.5);
          dummy.position.set(x, y, z);
          dummy.scale.setScalar(0.65);
          particleRef.current.setColorAt(i, cClean);
        }
        dummy.updateMatrix();
        particleRef.current.setMatrixAt(i, dummy.matrix);
      }
      particleRef.current.instanceMatrix.needsUpdate = true;
      if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
    }
  });

  const expPlenum = explodeFactor * 0.9;
  const expHopper = explodeFactor * 0.95;

  return (
    <group>
      {/* Main Filter Housing */}
      {!hiddenComponents.housing && (
        <group>
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[housingW, chamberH, housingD]} />
            <meshStandardMaterial
              {...matProps({
                color: '#4C9EFF',
                highlighted: highlightedComponent === 'housing',
                wireframe,
                clippingPlanes,
                opacity: 0.2,
                transparent: true,
              })}
            />
          </mesh>
          {/* Upper Clean Plenum */}
          <mesh position={[0, chamberH / 2 + plenumH / 2 + expPlenum, 0]}>
            <boxGeometry args={[housingW, plenumH, housingD]} />
            <meshStandardMaterial
              {...matProps({
                color: '#3B7DD8',
                highlighted: highlightedComponent === 'housing',
                wireframe,
                clippingPlanes,
                opacity: 0.32,
                transparent: true,
              })}
            />
          </mesh>
          {/* Dirty Inlet Duct */}
          <mesh position={[-housingW / 2 - 0.35, -chamberH * 0.28, 0]}>
            <boxGeometry args={[0.7, 0.45, Math.min(housingD * 0.6, 0.9)]} />
            <meshStandardMaterial
              {...matProps({
                color: '#E6A23C',
                highlighted: highlightedComponent === 'housing',
                wireframe,
                clippingPlanes,
                opacity: 0.55,
                transparent: true,
              })}
            />
          </mesh>
          {/* Clean Outlet Duct */}
          <mesh position={[housingW / 2 + 0.35, chamberH / 2 + plenumH / 2 + expPlenum, 0]}>
            <boxGeometry args={[0.7, 0.4, Math.min(housingD * 0.5, 0.8)]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'housing',
                wireframe,
                clippingPlanes,
                opacity: 0.55,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Tube Sheet */}
      {!hiddenComponents.tubesheet && (
        <mesh position={[0, chamberH / 2 - 0.05 + expPlenum * 0.45, 0]}>
          <boxGeometry args={[housingW - 0.04, 0.05, housingD - 0.04]} />
          <meshStandardMaterial
            {...matProps({
              color: '#94A3B8',
              highlighted: highlightedComponent === 'tubesheet',
              wireframe,
              clippingPlanes,
            })}
          />
        </mesh>
      )}

      {/* Dynamic Filter Bag Array */}
      {!hiddenComponents.bags && (
        <group position={[0, chamberH / 2 - 0.08 - lb / 2, 0]}>
          {bagPositions.map(([x, , z], idx) => (
            <mesh key={idx} position={[x, 0, z]}>
              <cylinderGeometry args={[db / 2, db / 2, lb, 14]} />
              <meshStandardMaterial
                {...matProps({
                  color: '#CBD5E1',
                  highlighted: highlightedComponent === 'bags',
                  wireframe,
                  clippingPlanes,
                  roughness: 0.75,
                  metalness: 0.1,
                })}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Pulse-Jet Header Manifold */}
      {!hiddenComponents.pulse_header && (
        <group position={[0, chamberH / 2 + 0.22 + expPlenum * 0.8, 0]}>
          {Array.from({ length: rows }).map((_, r) => {
            const z = (r - (rows - 1) / 2) * pitch;
            return (
              <mesh key={r} position={[0, 0, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.025, 0.025, housingW * 0.92, 12]} />
                <meshStandardMaterial
                  {...matProps({
                    color: '#26C6A0',
                    highlighted: highlightedComponent === 'pulse_header',
                    wireframe,
                    clippingPlanes,
                  })}
                />
              </mesh>
            );
          })}
          {/* Compressed Air Header Tank */}
          <mesh position={[-housingW / 2 - 0.14, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, housingD * 0.9, 16]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'pulse_header',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Hopper */}
      {!hiddenComponents.hopper && (
        <mesh position={[0, -chamberH / 2 - hopperH / 2 - expHopper, 0]} rotation={[0, Math.PI / 4, 0]}>
          <cylinderGeometry args={[Math.max(housingW, housingD) * 0.65, 0.18, hopperH, 4]} />
          <meshStandardMaterial
            {...matProps({
              color: '#64748B',
              highlighted: highlightedComponent === 'hopper',
              wireframe,
              clippingPlanes,
              opacity: 0.6,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Pulse-Jet Flash & Particles */}
      {!hiddenComponents.particles && (
        <group>
          <mesh ref={pulseRef} visible={false}>
            <boxGeometry args={[housingW * 0.85, lb * 0.55, db * 1.4]} />
            <meshBasicMaterial color="#38BDF8" transparent opacity={0.32} />
          </mesh>
          <instancedMesh ref={particleRef} args={[undefined, undefined, PARTICLE_COUNT]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshBasicMaterial toneMapped={false} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
};
