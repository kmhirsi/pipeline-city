import { describe, expect, it } from 'vitest';
import { overlaps } from '@/core/ui/place';
import { cardSpot, offSpot, tipSpot } from './cardSpot';
import { inView, placeAll } from './perfPlace';

const free = { x: 0, y: 100, w: 1600, h: 700 };
const field = { free, gap: 8, blocked: [], parts: [] };
const pill = { w: 120, h: 34 };

describe('where the pills stand', () => {
  it('puts a pill under its part, in the middle', () => {
    const part = { x: 500, y: 300, w: 200, h: 100 };
    const at = placeAll([{ id: 'cpu', ...pill, part }], field);
    expect(at.get('cpu')).toStrictEqual({ x: 540, y: 408, slot: 'below' });
  });

  it('finds room for three cards at three drives that lie closer together than the cards are high', () => {
    const boxes = [0, 1, 2].map((k) => ({
      id: `d${k}`,
      w: 180,
      h: 43,
      part: { x: 650, y: 460 + k * 35, w: 110, h: 28 },
    }));
    const at = [...placeAll(boxes, { ...field, parts: boxes.map((b) => b.part) }).values()];
    expect(at.map((s) => s.slot.replace(/[\d.-]+$/u, ''))).toStrictEqual(['right', 'right', 'below']);
  });

  it('stays in the case when it can', () => {
    const part = { x: 520, y: 300, w: 60, h: 20 },
      below = { x: 400, y: 325, w: 400, h: 100 };
    const inCase = { ...field, parts: [below], home: { x: 500, y: 200, w: 600, h: 500 } };
    const at = placeAll([{ id: 'nic', ...pill, part }], inCase).get('nic');
    expect(at?.slot).toBe('right');
    expect(at?.x).toBeGreaterThan(500);
  });

  it('keeps pills of near parts apart', () => {
    const boxes = [0, 1, 2, 3, 4].map((k) => ({
      id: `d${k}`,
      w: pill.w,
      h: pill.h,
      part: { x: 600 + k * 20, y: 400 + k * 12, w: 60, h: 20 },
    }));
    const at = [...placeAll(boxes, field).values()].map((s) => ({ x: s.x, y: s.y, w: pill.w, h: pill.h }));
    const clashes = at.flatMap((a, i) => at.slice(i + 1).filter((b) => overlaps(a, b)));
    expect(at.length).toBeGreaterThan(2);
    expect(clashes).toStrictEqual([]);
  });

  it('stays in the free area and off what is blocked', () => {
    const part = { x: 20, y: 740, w: 200, h: 50 };
    const blocked = [{ x: 228, y: 700, w: 300, h: 100 }];
    const at = placeAll([{ id: 'nic', ...pill, part }], { ...field, blocked }).get('nic');
    expect(at?.slot).toBe('above');
  });

  it('covers a neighbour as little as it can', () => {
    const part = { x: 500, y: 300, w: 200, h: 100 },
      below = { x: 480, y: 405, w: 240, h: 100 };
    const at = placeAll([{ id: 'cpu', ...pill, part }], { ...field, parts: [part, below] }).get('cpu');
    expect(at?.slot).toBe('right');
  });

  it('keeps the side it has while that is almost as good', () => {
    const part = { x: 500, y: 300, w: 200, h: 100 };
    const at = placeAll([{ id: 'cpu', ...pill, part, was: 'left' }], field).get('cpu');
    expect(at?.slot).toBe('left');
  });

  it('gives a part out of view no pill', () => {
    const part = { x: 1590, y: 300, w: 200, h: 100 };
    expect(inView(part, free)).toBe(false);
    expect(placeAll([{ id: 'cpu', ...pill, part }], field).size).toBe(0);
  });
});

describe('where the full card stands', () => {
  const card = { w: 360, h: 300 };

  it('stands beside its pill, whole in the free area', () => {
    const at = tipSpot(card, { x: 1300, y: 750, ...pill }, { free, gap: 8 });
    expect(at).toStrictEqual({ x: 932, y: 500, slot: 'tip' });
  });

  it('takes the first corner that covers no mark, and keeps the one it has', () => {
    const keep = [{ x: 1300, y: 200, w: 80, h: 30 }];
    expect(cardSpot(card, { free, keep: [] }).slot).toBe('top-right');
    expect(cardSpot(card, { free, keep }).slot).toBe('top-left');
    expect(cardSpot(card, { free, keep: [], was: 'top-left' }).slot).toBe('top-left');
  });

  it('stands at the bottom of a phone', () => {
    const phone = { x: 8, y: 150, w: 374, h: 560 };
    expect(cardSpot(card, { free: phone, keep: [] })).toStrictEqual({ x: 15, y: 410, slot: 'bottom' });
  });

  it('puts the line of a PC that is off low in the middle, over what stands there', () => {
    const line = { w: 300, h: 40 },
      keys = { x: 640, y: 750, w: 60, h: 30 };
    expect(offSpot(line, free, [])).toStrictEqual({ x: 650, y: 760, slot: 'off' });
    expect(offSpot(line, free, [keys])).toStrictEqual({ x: 650, y: 700, slot: 'off' });
  });
});
