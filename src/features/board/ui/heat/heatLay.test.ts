import { describe, expect, it } from 'vitest';
import * as place from '@/core/ui/place';
import * as lay from './heatLay';

const free: place.Rect = { x: 0, y: 70, w: 1920, h: 900 };
const area = { free, gap: 12, blocked: [] };
const FULL = { w: 470, h: 125 };
const CHIP = { w: 120, h: 28 };

/** The boxes that cover another one, or leave the free area. */
function faults(
  boxes: readonly { id: string; w: number; h: number }[],
  at: ReadonlyMap<string, { x: number; y: number }>,
) {
  const rects = boxes.flatMap(({ id, w, h }) => {
    const s = at.get(id);
    return s ? [{ id, x: s.x, y: s.y, w, h }] : [];
  });
  const over = rects.flatMap((a, i) => rects.slice(i + 1).filter((b) => place.overlaps(a, b)));
  const out = rects.filter(
    (r) => r.x < free.x || r.y < free.y || r.x + r.w > free.x + free.w || r.y + r.h > free.y + free.h,
  );
  return { over: over.map((r) => r.id), out: out.map((r) => r.id) };
}
const NONE = { over: [], out: [] };

/** PCs in rows of four. */
const pcs = (n: number): lay.MachineAt[] =>
  Array.from({ length: n }, (_, k) => ({
    id: `pc${k}`,
    ...FULL,
    at: { x: 60 + (k % 4) * 450, y: 360 + Math.floor(k / 4) * 260, w: 300, h: 230 },
    side: 'over',
  }));
const serverAt = (k: number, size: { w: number; h: number }): lay.MachineAt => ({
  id: `s${k}`,
  ...size,
  at: { x: 700, y: 120 + k * 64, w: 500, h: 56 },
  side: 'beside',
});
const pcAt = (x: number, was?: string): lay.MachineAt[] => [
  { id: 'pc0', ...FULL, at: { x, y: 360, w: 300, h: 230 }, side: 'over', was },
];

describe('the boxes of the machines', () => {
  it('stand over the middle of their case', () => {
    const at = lay.layMachines(pcAt(300), area).get('pc0');
    expect(at).toStrictEqual({ x: 215, y: 360 - 12 - 125, slot: 'above0' });
  });

  it('never cover each other, however many machines stand in the room', () => {
    for (const n of [2, 3, 5, 8]) {
      const boxes = pcs(n);
      expect(faults(boxes, lay.layMachines(boxes, area))).toStrictEqual(NONE);
    }
  });

  it('give the first ones a place when there is no room for all', () => {
    const at = lay.layMachines(pcs(8), { ...area, free: { ...free, w: 900, h: 500 } });
    expect([...at.keys()][0]).toBe('pc0');
    expect(at.size).toBeLessThan(8);
  });

  it('keep clear of what else stands there, and keep their side while they can', () => {
    const over = { x: 0, y: 200, w: 600, h: 100 },
      side = lay.layMachines(pcs(1), { ...area, blocked: [over] }).get('pc0')?.slot;
    expect(side).toBe('right');
    const held = pcAt(60, 'above0-start');
    expect(lay.layMachines(held, area).get('pc0')?.slot).toBe('above0-start');
  });

  it('say nothing of a machine that is out of view', () => {
    const gone = pcAt(2100);
    expect(lay.layMachines(gone, area).size).toBe(0);
  });

  it('stand beside the servers of a full rack, one for each', () => {
    const servers = [serverAt(0, FULL), ...Array.from({ length: 11 }, (_, k) => serverAt(k + 1, CHIP))];
    const at = lay.layMachines(servers, area);
    expect(at.size).toBe(12);
    expect(faults(servers, at)).toStrictEqual(NONE);
  });
});

describe('the card of the open machine', () => {
  const card = { w: 405, h: 450 },
    home = { x: 568, y: 146, w: 790, h: 760 };

  it('stands beside the machine', () => {
    expect(lay.cardPlace(card, { free, gap: 8, home, keep: [] })).toMatchObject({ slot: 'beside', x: 568 + 790 + 16 });
  });

  it('stands in a corner clear of the hot parts when the machine fills the view', () => {
    const at = lay.cardPlace(card, {
      free,
      gap: 8,
      home: { x: -400, y: -200, w: 2800, h: 1600 },
      keep: [{ x: 1600, y: 200, w: 200, h: 200 }],
    });
    expect(at.slot).toBe('top-left');
  });

  it('stands at the bottom of a phone', () => {
    const phone = { x: 8, y: 60, w: 374, h: 640 };
    const at = lay.cardPlace({ w: 374, h: 180 }, { free: phone, gap: 8, home, keep: [] });
    expect(at).toMatchObject({ slot: 'bottom', y: 60 + 640 - 180 });
  });
});

describe('the small card of a tag', () => {
  it('stands on a side that is clear of the other hot tags', () => {
    const tag = { x: 800, y: 450, w: 170, h: 37 },
      size = { w: 340, h: 230 },
      other = { x: 900, y: 396, w: 160, h: 37 };
    expect(lay.tipPlace(size, tag, { free, gap: 8, keep: [] }).x).toBe(978);
    expect(lay.tipPlace(size, tag, { free, gap: 8, keep: [other] }).x).toBe(800 - 8 - 340);
  });
});

describe('the tags of the parts', () => {
  const home = { x: 568, y: 146, w: 790, h: 760 },
    card = { x: 1374, y: 160, w: 405, h: 450 };
  const parts = Array.from({ length: 14 }, (_, k) => ({
    x: 640 + (k % 5) * 90,
    y: 300 + Math.floor(k / 5) * 60,
    w: 80,
    h: 50,
  }));
  const tags: lay.TagAt[] = [
    ...parts.slice(0, 3).map((part, k) => ({ id: `p${k}`, part, hot: true, w: 160, h: 37 })),
    ...parts.slice(3).map((part, k) => ({ id: `p${k + 3}`, part, hot: false, w: 66, h: 28 })),
  ];
  const field = { free, gap: 8, blocked: [card], parts, home };

  it('never cover each other or the card, with fourteen parts close together', () => {
    const at = lay.layTags(tags, field),
      all = [...tags, { id: 'card', w: card.w, h: card.h }];
    expect(at.size).toBeGreaterThan(10);
    at.set('card', { ...card, slot: 'card' });
    expect(faults(all, at)).toStrictEqual(NONE);
  });

  it('place the hot parts first: each has its tag', () => {
    const at = lay.layTags(tags.toReversed(), field);
    expect(['p0', 'p1', 'p2'].filter((id) => at.has(id))).toHaveLength(3);
  });
});
