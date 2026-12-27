// The ways a server's overlays draw (docs/render/rack.md "The overlays"): the power and the data over its board, the air through it, and the player's times.
import { describe, expect, it, test } from 'vitest';
import { TRAIL } from '../air/partConst';
import { ServerAir } from './airlanes';
import { boardCopper } from './boardcopper';
import { BOARD, CHASSIS, FANS, SERVER, mm } from './plan';
import { isPlaying, servicePose, toAndFro } from './player';
import { COUNTS, inTheWay, shutPose } from './poses';
import { dataRuns, levelIn, powerRuns } from './runs';
import { drawOf, offState, runningState } from './state';

const BOTH = [CHASSIS.short, CHASSIS.deep];
const total = (s: ReturnType<typeof runningState>): number =>
  Object.values(drawOf(s))
    .flat()
    .reduce((n, w) => n + w, 0);

/** The air of a server `d` deep after four seconds in a state. */
const run = (state: ReturnType<typeof runningState>, d: number): ServerAir => {
  const air = new ServerAir(d);
  for (let k = 0; k < 120; k++) {
    air.step(1 / 30, state);
  }
  return air;
};
/** The first point of each parcel. */
const heads = (a: ServerAir): { x: number; y: number; z: number; t: number; lit: boolean; lane: number }[] =>
  Array.from({ length: a.count }, (_, i) => {
    const [x = 0, y = 0, z = 0] = a.P.subarray(i * TRAIL * 3);
    return { x, y, z, t: a.T[i] ?? 0, lit: (a.A[i] ?? 0) > 0, lane: Math.floor((i * FANS.n) / a.count) };
  });

describe('the ways over the board', () => {
  it.each(BOTH)('stay inside the case', (chassis) => {
    for (const r of [...powerRuns(chassis), ...dataRuns(chassis)]) {
      const xs = r.pts.map(([x]) => Math.abs(x)),
        ys = r.pts.map((p) => p[1]),
        zs = r.pts.map((p) => p[2]);
      expect(Math.max(...xs)).toBeLessThanOrEqual(mm(SERVER.w / 2));
      expect(Math.min(...ys)).toBeGreaterThan(0);
      expect(Math.max(...ys)).toBeLessThan(mm(SERVER.h));
      expect(Math.min(...zs)).toBeGreaterThanOrEqual(-mm(chassis.d));
      expect(Math.max(...zs)).toBeLessThanOrEqual(0);
    }
  });

  it.each(BOTH)('have their own names', (chassis) => {
    for (const runs of [powerRuns(chassis), dataRuns(chassis)]) {
      expect(new Set(runs.map((r) => r.id)).size).toBe(runs.length);
    }
  });

  it('are dark while the server is off, and brighter with more work', () => {
    for (const r of [...powerRuns(CHASSIS.deep), ...dataRuns(CHASSIS.deep)]) {
      expect(r.load(offState())).toBe(0);
      expect(r.load(runningState(0.9))).toBeGreaterThan(r.load(runningState(0.2)));
    }
  });

  it('share what the supplies draw, less their loss', () => {
    for (const work of [0, 0.5, 1]) {
      const s = runningState(work),
        given = s.supplies.reduce((n, p) => n + p.watts, 0);
      expect(total(s) / given).toBeCloseTo(1 / 1.08, 3);
    }
    expect(levelIn(0)).toBe(0);
    expect(levelIn(5000)).toBe(1);
  });
});

describe('the copper of the board', () => {
  it.each(BOTH)('stays on the board, its pour stitched where no run is', ({ d }) => {
    const { traces, vias } = boardCopper(d),
      xs = traces.flatMap((t) => t.pts.map((p) => p[0])),
      ys = traces.flatMap((t) => t.pts.map((p) => p[1])),
      ground = vias.filter((v) => v.gnd === true);
    expect(Math.min(...xs)).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(mm(BOARD.w));
    expect(Math.min(...ys)).toBeGreaterThan(-mm(d - CHASSIS.short.d));
    expect(Math.max(...ys)).toBeLessThan(mm(BOARD.d));
    expect(ground.length).toBeGreaterThan(200);
  });
});

describe('the air of a server', () => {
  it.each(BOTH)('comes in cool at the front and leaves warm at the rear, inside the case', ({ d }) => {
    const s = runningState(0.8),
      all = heads(run(s, d)),
      before = all.filter((p) => p.z > 0),
      behind = all.filter((p) => p.z < -mm(d));
    expect(before.length).toBeGreaterThan(0);
    expect(behind.length).toBeGreaterThan(0);
    expect(Math.max(...before.map((p) => p.t))).toBeCloseTo(s.inletC, 1);
    expect(Math.min(...behind.map((p) => p.t))).toBeGreaterThan(s.inletC + 4);
    const inside = all.filter((q) => q.z === Math.min(0, Math.max(-mm(d), q.z)));
    for (const p of inside) {
      expect(Math.abs(p.x)).toBeLessThan(mm(SERVER.w / 2));
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(mm(SERVER.h));
    }
  });

  it('is still behind a fan that failed, and with the server off', () => {
    const s = runningState(0.8),
      fans = s.fans.map(({ speed }, k) => ({ speed, failed: k === 2 })),
      failed = { ...s, fans };
    const { d } = CHASSIS.short,
      lit = run(failed, d),
      off = run(offState(), d),
      blowing = heads(lit).filter((p) => p.lit);
    expect(new Set(blowing.map((p) => p.lane))).toStrictEqual(new Set([0, 1, 3, 4]));
    expect(heads(off).filter((p) => p.lit)).toStrictEqual([]);
  });
});

describe('the pose player', () => {
  it('goes out, rests, comes back and rests', () => {
    const way = [0, 1, 2, 2.7, 3.7, 4.7, 5.3].map((t) => Number(toAndFro(t, 2).toFixed(6)));
    expect(way).toStrictEqual([0, 0.5, 1, 1, 0.5, 0, 0]);
  });

  it.each(BOTH)('does the whole work in an order that nothing blocks', (chassis) => {
    const poses = Array.from({ length: 300 }, (_, k) => servicePose(k / 10, chassis)),
      out = poses.filter((p) => p.cpu.some((u) => u > 0)),
      blocked = out.flatMap((p) => inTheWay(p, 'cpu', { k: 0, chassis }));
    expect(Math.max(...out.flatMap((p) => p.cpu))).toBe(1);
    expect(blocked).toStrictEqual([]);
    expect(servicePose(0, chassis)).toStrictEqual(shutPose());
  });
});

test('names the movements it knows', () => {
  expect(['service', 'lid', 'psu'].every((s) => isPlaying(s))).toBe(true);
  expect(isPlaying('')).toBe(false);
  expect(COUNTS.fan).toBe(FANS.n);
});
