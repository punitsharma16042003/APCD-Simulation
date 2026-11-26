import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { num } from '../../simulation/physicsCommon';
import { DeviceModelProps, matProps } from '../shared3d';

const PARTICLE_COUNT = 180;

export const VenturiModel: React.FC<DeviceModelProps> = ({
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
  const Dt = num(params, 'throat_diameter', 0.3);
  const Lt = num(params, 'throat_length', 0.6);
  const lg = num(params, 'liquid_gas_ratio', 1.4);

  const rThroat = (Dt / 2) * 1.4;
  const rInlet = Math.max(rThroat * 2.1, 0.42);
  const convLen = 0.9;
  const diffLen = 1.45;
  const throatLen = Math.max(0.3, Lt * 1.15);

  const xConv = -throatLen / 2 - convLen / 2;
  const xDiff = throatLen / 2 + diffLen / 2;
  const sepX = throatLen / 2 + diffLen + 0.55;
  const sepR = rInlet * 1.25;
  const sepH = 2.1;

  const throatVel = Number(result.specificMetric?.value ?? 60);
  const velScale = Math.min(2.2, Math.max(0.5, throatVel / 60));

  const particleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
        phase: i / PARTICLE_COUNT,
        ang: ((i * 137.5) % 360) * (Math.PI / 180),
        rFrac: 0.25 + (((i * 43) % 100) / 100) * 0.65,
        isDroplet: i % 3 === 0,
      })),
    []
  );

  const cDust = useMemo(() => new THREE.Color('#F97316'), []);
  const cDrop = useMemo(() => new THREE.Color('#38BDF8'), []);
  const cSlurry = useMemo(() => new THREE.Color('#26C6A0'), []);

  useFrame((state) => {
    if (!particleRef.current || hiddenComponents.particles) return;
    const t = state.clock.elapsedTime * (animateFlow ? 0.3 * flowSpeed * velScale : 0);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const s = seeds[i];
      const u = (s.phase + t) % 1;
      let x = 0;
      let y = 0;
      let z = 0;

      if (u < 0.25) {
        // Converging inlet
        const p = u / 0.25;
        x = xConv - convLen / 2 + p * convLen;
        const r = (rInlet * (1 - p) + rThroat * p) * s.rFrac;
        y = Math.cos(s.ang) * r;
        z = Math.sin(s.ang) * r;
        particleRef.current.setColorAt(i, s.isDroplet ? cDrop : cDust);
      } else if (u < 0.48) {
        // High-speed throat mixing & atomization
        const p = (u - 0.25) / 0.23;
        x = -throatLen / 2 + p * throatLen;
        const r = rThroat * s.rFrac * (s.isDroplet ? 0.95 : 0.8);
        y = Math.cos(s.ang + p * 2.5) * r;
        z = Math.sin(s.ang + p * 2.5) * r;
        particleRef.current.setColorAt(i, s.isDroplet ? cDrop : cDust);
      } else if (u < 0.72) {
        // Diffuser expansion
        const p = (u - 0.48) / 0.24;
        x = throatLen / 2 + p * diffLen;
        const r = (rThroat * (1 - p) + rInlet * p) * s.rFrac;
        y = Math.cos(s.ang + 2.5 + p * 2.0) * r;
        z = Math.sin(s.ang + 2.5 + p * 2.0) * r;
        particleRef.current.setColorAt(i, s.isDroplet ? cDrop : cSlurry);
      } else {
        // Inside cyclonic separator: droplets fall to sump, gas spirals up
        const p = (u - 0.72) / 0.28;
        const angle = p * 2.2 * Math.PI * 2 + s.ang;
        const r = sepR * (s.isDroplet ? 0.78 : 0.35);
        x = sepX + Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = s.isDroplet ? -p * sepH * 0.55 : p * sepH * 0.65;
        particleRef.current.setColorAt(i, s.isDroplet ? cDrop : cSlurry);
      }

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(s.isDroplet ? 0.6 + lg * 0.15 : 0.75);
      dummy.updateMatrix();
      particleRef.current.setMatrixAt(i, dummy.matrix);
    }
    particleRef.current.instanceMatrix.needsUpdate = true;
    if (particleRef.current.instanceColor) particleRef.current.instanceColor.needsUpdate = true;
  });

  const expSep = explodeFactor * 0.9;
  const expNoz = explodeFactor * 0.65;

  return (
    <group position={[-0.4, 0, 0]}>
      {/* Converging Cone */}
      {!hiddenComponents.converging && (
        <mesh position={[xConv - explodeFactor * 0.5, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[rThroat, rInlet, convLen, 36, 1, true]} />
          <meshStandardMaterial
            {...matProps({
              color: '#4C9EFF',
              highlighted: highlightedComponent === 'converging',
              wireframe,
              clippingPlanes,
              opacity: 0.38,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Venturi Throat */}
      {!hiddenComponents.throat && (
        <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[rThroat, rThroat, throatLen, 36, 1, true]} />
          <meshStandardMaterial
            {...matProps({
              color: '#26C6A0',
              highlighted: highlightedComponent === 'throat',
              wireframe,
              clippingPlanes,
              opacity: 0.45,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Diverging Diffuser */}
      {!hiddenComponents.diffuser && (
        <mesh position={[xDiff + explodeFactor * 0.4, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[rInlet, rThroat, diffLen, 36, 1, true]} />
          <meshStandardMaterial
            {...matProps({
              color: '#3B7DD8',
              highlighted: highlightedComponent === 'diffuser',
              wireframe,
              clippingPlanes,
              opacity: 0.38,
              transparent: true,
            })}
          />
        </mesh>
      )}

      {/* Water Spray Ring Manifold */}
      {!hiddenComponents.nozzles && (
        <group position={[-throatLen / 2 - 0.05, expNoz, 0]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[rThroat + 0.08, 0.025, 10, 32]} />
            <meshStandardMaterial
              {...matProps({
                color: '#38BDF8',
                highlighted: highlightedComponent === 'nozzles',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
          <mesh position={[0, rThroat + 0.25, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.35, 12]} />
            <meshStandardMaterial
              {...matProps({
                color: '#38BDF8',
                highlighted: highlightedComponent === 'nozzles',
                wireframe,
                clippingPlanes,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Cyclonic Mist Eliminator */}
      {!hiddenComponents.separator && (
        <group position={[sepX + expSep, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[sepR, sepR, sepH, 36, 1, true]} />
            <meshStandardMaterial
              {...matProps({
                color: '#64748B',
                highlighted: highlightedComponent === 'separator',
                wireframe,
                clippingPlanes,
                opacity: 0.32,
                transparent: true,
              })}
            />
          </mesh>
          {/* Clean Gas Top Stack */}
          <mesh position={[0, sepH / 2 + 0.28, 0]}>
            <cylinderGeometry args={[sepR * 0.45, sepR * 0.45, 0.56, 28]} />
            <meshStandardMaterial
              {...matProps({
                color: '#26C6A0',
                highlighted: highlightedComponent === 'separator',
                wireframe,
                clippingPlanes,
                opacity: 0.55,
                transparent: true,
              })}
            />
          </mesh>
          {/* Bottom Slurry Cone */}
          <mesh position={[0, -sepH / 2 - 0.35, 0]}>
            <cylinderGeometry args={[sepR, 0.12, 0.7, 32]} />
            <meshStandardMaterial
              {...matProps({
                color: '#475569',
                highlighted: highlightedComponent === 'separator',
                wireframe,
                clippingPlanes,
                opacity: 0.6,
                transparent: true,
              })}
            />
          </mesh>
        </group>
      )}

      {/* Particles */}
      {!hiddenComponents.particles && (
        <instancedMesh ref={particleRef} args={[undefined, undefined, PARTICLE_COUNT]}>
          <sphereGeometry args={[0.032, 8, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
};
