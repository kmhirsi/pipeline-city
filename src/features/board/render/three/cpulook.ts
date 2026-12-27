// The heat spreader of each processor (cpu3d.ts), by its spec's `visual`: the standard line's satin nickel, flat on the first two tiers and stepped on the others; a
// maker's own metal and shape (docs/BRAND_CHOICE.md).
import type { MeshStandardMaterial } from 'three';
import { mat } from '@/core/render/three/materials';
import type { CpuSpec } from '@/features/board/sim/specs';
import { brushed, tiled } from './casekit3d';

export interface LidLook {
  /** The plateau, and the flange under it when it is of another metal. */
  top: MeshStandardMaterial;
  flange: MeshStandardMaterial;
  form: 'flat' | 'stepped' | 'studded' | 'tall';
}

const metal = (color: number, roughness: number): MeshStandardMaterial =>
  mat(color, { metalness: 0.78, roughness, map: tiled(brushed(), 1, 1) });

const INK: Record<string, string> = { 'cpu-flock': 'rgba(16,18,22,0.85)', 'cpu-flare': 'rgba(36,14,6,0.88)' };
/** The laser's ink on the lid. */
export const lidInk = (spec: CpuSpec): string => INK[spec.visual] ?? 'rgba(38,42,50,0.78)';

export function lidLook(spec: CpuSpec): LidLook {
  if (spec.visual === 'cpu-flock') {
    // four small blocks on the flange, two on each side: one over each core
    const grey = metal(0x7d_81_88, 0.52);
    return { top: grey, flange: grey, form: 'studded' };
  }
  if (spec.visual === 'cpu-flare') {
    // (polished copper: the brushed lines on this colour read as wood)
    const copper = mat(0xd0_6e_48, { metalness: 0.92, roughness: 0.24 });
    return { top: copper, flange: metal(0x1b_1c_20, 0.45), form: 'tall' };
  }
  const nickel = metal(0xb9_ba_bf, 0.36);
  return { top: nickel, flange: nickel, form: spec.tier <= 1 ? 'flat' : 'stepped' };
}
