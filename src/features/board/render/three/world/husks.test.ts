/* oxlint-disable import/max-dependencies -- a room of PCs with and without machines */
// Which PCs have no machine: those that draw from afar and are not the last one that had the focus (`husks.ts`).
import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import * as graphicsTier from '@/app/graphicsTier';
import { hover } from '@/app/hover';
import { caseOf } from '@/app/pcId';
import { setLayoutTier } from '../../layout/layout';
import { isHusk } from '../far/husk';
import { newRow } from '../far/model';
import type * as modelTypes from '../far/model';
import { farNow, takeSeat } from './far';
import { crowded, huskStep, keptBeside } from './husks';
import * as pcbuild from './pcbuild';
import { twoPcs } from './pcs.testkit';

const isModel = (x: unknown): x is modelTypes.FarModel => typeof x === 'object' && x !== null && 'close' in x;

/** A computer with little memory: most machines are freed. */
const small = { renderer: '', cores: 4, memoryGb: 4, width: 1920, height: 1080, dpr: 1 };

beforeEach(() => {
  setLayoutTier(2, 2);
  vi.spyOn(performance, 'now').mockReturnValue(1e6);
  vi.spyOn(graphicsTier, 'device').mockReturnValue(small);
});
afterEach(() => {
  setLayoutTier(0, 0);
  hover.value = null;
  vi.restoreAllMocks();
});

/** The room with PC 1 in focus and PCs 2 and 3 as far ones; PC 2 had the focus last. */
function room() {
  const world = twoPcs(),
    { c, still, two } = world,
    three = twoPcs().still,
    { held } = c,
    model: unknown = {
      root: new Group(),
      scale: 0.03,
      side: 1024,
      close: vi.fn<() => void>(),
      remove: vi.fn<() => void>(),
    };
  assert(isModel(model));
  held.others = [
    { ...still, leftAt: 900_000 },
    { ...three, id: 3 },
  ];
  const eye = { distance: 1e6 },
    camera = { fov: 30, position: two.root.position.clone() };
  Object.assign(c.stage, { camera, H: 1000, renderer: { getPixelRatio: () => 1 } });
  camera.position.z += eye.distance;
  for (const pc of held.others) {
    held.far.seats.set(pc.m, { key: 'k', model, slot: 0, row: newRow(), whole: true });
    held.far.rests.set(pc.m, { key: 'k', s: pc.s, time: 9 });
  }
  const start = vi.spyOn(pcbuild, 'startPc').mockReturnValue();
  return { ...world, held, camera, start };
}
const husks = ({ held }: ReturnType<typeof room>): number[] =>
  held.others.filter((pc) => isHusk(pc.m)).map((pc) => pc.id);

describe('a computer with much memory', () => {
  it('keeps the machines of three PCs, and one on a smaller or an unknown one', () => {
    expect(keptBeside({ memoryGb: 32, cores: 8 })).toBe(3);
    expect(keptBeside({ memoryGb: 8, cores: 24 })).toBe(3);
    expect(keptBeside({ memoryGb: 0, cores: 24 })).toBe(3);
    expect(keptBeside({ memoryGb: 4, cores: 24 })).toBe(1);
    expect(keptBeside({ memoryGb: 8, cores: 8 })).toBe(1);
    expect(keptBeside({ memoryGb: 0, cores: 0 })).toBe(1);
  });
  it('frees no machine of the two that stand beside', () => {
    vi.spyOn(graphicsTier, 'device').mockReturnValue({ ...small, memoryGb: 32 });
    const r = room();
    huskStep(r.c);
    huskStep(r.c);
    expect(husks(r)).toStrictEqual([]);
  });
});

describe('a PC that draws from afar', () => {
  it('gives up its machine, but the last one that had the focus keeps its own', () => {
    const r = room();
    huskStep(r.c);
    huskStep(r.c);
    expect(husks(r)).toStrictEqual([3]);
    expect(r.held.others[1]?.chips).toBeNull();
    expect(r.start).not.toHaveBeenCalled();
  });

  it('gets it back when the pointer is on it, when the eye is near and when its parts change', () => {
    const r = room();
    huskStep(r.c);
    hover.value = { id: caseOf(3), x: 0, y: 0 };
    huskStep(r.c);
    expect(r.start).toHaveBeenCalledOnce();
    hover.value = null;
    huskStep(r.c);
    expect(r.start).toHaveBeenCalledOnce();
    r.camera.position.copy(r.two.root.position);
    huskStep(r.c);
    expect(r.start).toHaveBeenCalledTimes(2);
    r.camera.position.z += 1e6;
    for (const rest of r.held.far.rests.values()) {
      rest.key = 'other';
    }
    huskStep(r.c);
    expect(r.start).toHaveBeenCalledTimes(3);
  });

  it('keeps its place in its model when its machine is there again', () => {
    const r = room();
    huskStep(r.c);
    const [, pc] = r.held.others;
    assert(pc);
    takeSeat(r.held, pc.m, r.two);
    expect(farNow(r.c, { ...pc, m: r.two })?.whole).toBe(true);
    expect(r.two.root.visible).toBe(false);
  });

  it('holds the next PC of a game back while three machines stand beside the one in focus, but not for long', () => {
    const r = room();
    expect(crowded(r.c)).toBe(false);
    r.held.others = [...r.held.others, { ...twoPcs().still, id: 4, cameAt: 999_000 }];
    expect(crowded(r.c)).toBe(true);
    vi.spyOn(performance, 'now').mockReturnValue(1_020_000);
    expect(crowded(r.c)).toBe(false);
  });
});
