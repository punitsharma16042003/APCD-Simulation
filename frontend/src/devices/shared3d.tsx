import * as THREE from 'three';
import { ParameterValues, SimulationResult } from '../types/apcd';

export interface DeviceModelProps {
  params: ParameterValues;
  result: SimulationResult;
  hiddenComponents: Record<string, boolean>;
  highlightedComponent: string | null;
  explodeFactor: number;
  clippingPlanes: THREE.Plane[];
  wireframe: boolean;
  animateFlow: boolean;
  flowSpeed: number;
}

export function matProps(opts: {
  color: string;
  highlighted?: boolean;
  wireframe?: boolean;
  clippingPlanes?: THREE.Plane[];
  opacity?: number;
  transparent?: boolean;
  metalness?: number;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  side?: THREE.Side;
}) {
  const highlighted = opts.highlighted ?? false;
  return {
    color: highlighted ? '#6BB2FF' : opts.color,
    wireframe: opts.wireframe ?? false,
    clippingPlanes: opts.clippingPlanes ?? [],
    clipShadows: true,
    transparent: opts.transparent ?? (opts.opacity !== undefined && opts.opacity < 1),
    opacity: opts.opacity ?? 1,
    metalness: opts.metalness ?? 0.55,
    roughness: opts.roughness ?? 0.38,
    emissive: highlighted ? '#4C9EFF' : opts.emissive ?? '#000000',
    emissiveIntensity: highlighted ? 0.35 : opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.DoubleSide,
  };
}
