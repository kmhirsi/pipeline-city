// The caches on the processor's die: where their hit rates stand when the die is open.
import { Box3, Vector3 } from 'three';
import { DIE_SHOW } from '@/core/render/lod/lod';
import { getSpec } from '@/features/board/sim/specs';
import { planOf } from '@/features/cpu/render/die/dieart';
import { CPU_S, DIE } from '../../render/layout/layout';
import { CPU_Z } from '../../render/three/cpu3d';

/** The keys of the model's cache details, and the block of the plan that each is about. */
const CACHES = [
  { key: 'codeCache', kind: 'icache' },
  { key: 'dataCache', kind: 'dcache' },
  { key: 'l2Cache', kind: 'l2' },
] as const;

export interface DieMark {
  key: string;
  box: Box3;
}

type Flat = Record<'x' | 'y' | 'w' | 'h', number>;

/** A flat box on the die's face (y goes down in the plan, up in the world). */
const boxAt = ({ x, y, w, h }: Flat, s: number): Box3 =>
  new Box3(new Vector3(x * s, -(y + h) * s, CPU_Z.die), new Vector3((x + w) * s, -y * s, CPU_Z.die));

/** The die's face in the world. */
export const dieFace = (): Box3 => boxAt(DIE, 1);

/** The die is open: its lid has faded, so its blocks can be read (`dieShow`). */
export const dieOpen = (width: number): boolean => width >= DIE_SHOW[1];

/** The cache blocks of a processor. With several cores, core 0's: its counters are the ones the model reads. */
export function dieMarks(specId: string): DieMark[] {
  const spec = getSpec(specId);
  if (spec?.kind !== 'cpu') {
    return [];
  }
  const { blocks } = planOf(spec);
  return CACHES.flatMap(({ key, kind }) => {
    const block = blocks.find((b) => b.kind === kind);
    return block ? [{ key, box: boxAt(block.rect, CPU_S) }] : [];
  });
}
