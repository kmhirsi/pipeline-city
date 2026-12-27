// The parts of a helper module the pointer finds (chipparts3d.ts), on the board: the blocks of the worked-out dies, and the data chips.

import type { Rect } from '@/features/cpu/render/core/cpuplan';
import type { HelperGeo } from './helpergeo';
import { FPU_PLAN, PART_OF, TAG_PLAN } from './helperplans';

export interface HelperPart {
  id: string;
  rect: Rect;
}

export function helperParts(geo: HelperGeo): HelperPart[] {
  const [first, ...rest] = geo.chips,
    plan = geo.kind === 'fpu' ? FPU_PLAN : TAG_PLAN;
  if (!first) {
    return [];
  }
  const { die } = first,
    k = die.w / plan.die.w;
  return [
    ...plan.blocks.map(({ kind, rect: b }) => ({
      id: PART_OF[kind],
      rect: { x: die.x + b.x * k, y: die.y + b.y * k, w: b.w * k, h: b.h * k },
    })),
    ...rest.map((c) => ({ id: 'data', rect: c.die })),
  ];
}
