// The order of the work on a server, and the ways its parts take (docs/render/rack.md "The order", "The movements").
import { describe, expect, it, test } from 'vitest';
import { ARM as LINKS, LANES, armLinks, armPath, armPoint } from './gear/arm';
import { swung } from './armaside';
import * as moves from './moves';
import { CHASSIS, RACKS, SERVER, SUPPLY } from './plan';
import { STEPS, heldOpen, inTheWay, isStill, shutPose, stepsBefore } from './poses';
import { cardRoom, riserSlots } from './serverplan';

const { short, deep } = CHASSIS;

describe('the order of the work', () => {
  it('goes from the rails to the processor', () => {
    expect(stepsBefore('cpu', deep)).toStrictEqual(['slide', 'lid', 'guide', 'heatsink', 'plate']);
    expect(stepsBefore('cpu', short)).toStrictEqual(['slide', 'lid', 'riser', 'guide', 'heatsink', 'plate']);
  });

  it('lets a drive out of a shut server, and a supply of the deep one once the cable arm is aside', () => {
    expect(stepsBefore('caddy', deep)).toStrictEqual([]);
    expect(stepsBefore('psu', deep)).toStrictEqual(['arm']);
    expect(stepsBefore('psu', short)).toStrictEqual([]);
    expect([STEPS.caddy, STEPS.psu, STEPS.fan].map((s) => s.live)).toStrictEqual([true, true, true]);
    expect([STEPS.guide, STEPS.dimm, STEPS.cpu].map((s) => s.live)).toStrictEqual([false, false, false]);
  });

  it('says what is in the way, by socket', () => {
    const pose = { ...shutPose(), slide: 1, lid: 1, guide: 1, heatsink: [1, 0], plate: [1, 0] };
    expect(inTheWay(pose, 'cpu', { k: 0, chassis: deep })).toStrictEqual([]);
    expect(inTheWay(pose, 'cpu', { k: 1, chassis: deep })).toStrictEqual(['heatsink', 'plate']);
  });

  it('holds the lid open while something under it is out', () => {
    const pose = { ...shutPose(), slide: 1, lid: 1, fan: [0, 1, 0, 0, 0] };
    expect(heldOpen(pose, 'lid', deep)).toStrictEqual(['fan']);
    expect(heldOpen(pose, 'slide', deep)).toStrictEqual(['lid', 'fan']);
  });

  it('is still when each part is in its place, or not there', () => {
    expect(isStill(shutPose())).toBe(true);
    expect(isStill({ ...shutPose(), fan: [0, 1, 0, 0, 0], psu: [1, 0] })).toBe(true);
    expect(isStill({ ...shutPose(), psu: [0.5, 0] })).toBe(false);
    expect(isStill({ ...shutPose(), slide: 1 })).toBe(false);
  });

  it('has a rule for every pose', () => {
    expect(Object.keys(shutPose()).toSorted()).toStrictEqual(Object.keys(STEPS).toSorted());
  });
});

const ways: [string, moves.Move][] = Object.entries(moves).flatMap(([name, m]): [string, moves.Move][] =>
  typeof m === 'object' ? [[name, m]] : [],
);

describe('the movements', () => {
  it.each(ways)('%s starts in its place, ends at its last key and never jumps', (_, m) => {
    const N = 200;
    for (const [c, keys] of Object.entries(m.way)) {
      const values = keys.map(([, v]) => v),
        { [values.length - 1]: last = 0 } = values,
        span = Math.max(...values) - Math.min(...values);
      expect(moves.moveAt(m, 0)[c]).toBeCloseTo(0);
      expect(moves.moveAt(m, 1)[c]).toBeCloseTo(last);
      for (let i = 1; i <= N; i++) {
        const [a = 0, b = 0] = [moves.moveAt(m, (i - 1) / N)[c], moves.moveAt(m, i / N)[c]];
        expect(Math.abs(b - a)).toBeLessThanOrEqual(span * 0.12);
        expect(b).toBeGreaterThanOrEqual(Math.min(...values) - 1e-6);
        expect(b).toBeLessThanOrEqual(Math.max(...values) + 1e-6);
      }
    }
  });

  it('fades only what is carried away', () => {
    expect(moves.solidAt(moves.LID, 1)).toBe(0);
    expect(moves.solidAt(moves.LID, 0.5)).toBe(1);
    expect(moves.solidAt(moves.SLIDE, 1)).toBe(1);
  });
});

describe('the cable arm', () => {
  it.each([RACKS.half, RACKS.full])('folds flat inside the depth of the rack and 80 mm', (rack) => {
    const rear = rack.rail - rack.chassis.d;
    for (const y of LANES) {
      for (const { 2: z } of armPath(0, y, rack.chassis)) {
        expect(rear + z).toBeGreaterThan(-80);
        expect(z).toBeLessThan(0);
      }
    }
  });

  it('stays beside the supplies in the short server', () => {
    const { inner } = armLinks(0, short);
    expect(inner.to[0] + LINKS.turn + LINKS.off).toBeLessThan(SUPPLY.x - SERVER.sheet);
  });

  it('swings clear of the supplies of the deep one, about its pivot on the rack', () => {
    const at = armPoint(0, 0.5, deep),
      [x, z] = [at[0], at[2]],
      [ax, az] = swung([x, z], 1);
    expect(ax).toBeLessThan(0);
    expect(Math.hypot(ax - LINKS.x, az - LINKS.outer)).toBeCloseTo(Math.hypot(x - LINKS.x, z - LINKS.outer));
    expect(swung([x, z], 0)).toStrictEqual([x, z]);
  });
});

test('gives the short server one slot for a short card, the deep one three for long cards', () => {
  expect(riserSlots(short)).toHaveLength(1);
  expect(riserSlots(deep)).toHaveLength(3);
  expect(cardRoom(short)).toBeLessThan(cardRoom(deep));
});
