// `seen.data.json` against the plan. Make it again after a change of the plan or of the window (about 6 minutes):
//   UPDATE_SEEN=1 npx vitest run src/features/room/render/three/outside/seen.test.ts
import { assert, beforeAll, describe, expect, it, vi } from 'vitest';
import { GLASS_Z } from '../room3d/consts';
import { WINDOW } from '../roomplan';
import { groundCells, keptGround, keptPavements, pavementRect, pavements } from './groundseen';
import { CURB, toOutside, topOf } from './plan';
import type * as planTypes from './plan';
import { GLASS, keptOf, planMark, reachOf, rectOf, seenPlan, shows } from './seen';
import { hiddenUnder } from './sightline';
import type * as sightlineTypes from './sightline';
import { massGeometries } from './towers/rings';

/** The parts of node this test uses. */
interface NodeFs {
  writeFileSync: (path: string, data: string) => void;
}
interface NodeUrl {
  fileURLToPath: (url: URL) => string;
}
interface NodeProcess {
  env: Record<string, string | undefined>;
}
const { env } = await vi.importActual<NodeProcess>('node:process');

/** The glass is looked out of from this many points across and up when the answer is made. */
const ACROSS = 19,
  UP = 17;

const share = (i: number, n: number): number => i / (n - 1);
const pane = (nx: number, ny: number): sightlineTypes.Eye[] =>
  Array.from({ length: nx * ny }, (_, k) =>
    toOutside(WINDOW.x + WINDOW.w * share(k % nx, nx), -(WINDOW.y + WINDOW.h * share(Math.floor(k / nx), ny)), GLASS_Z),
  );

/** The buildings' stages, each solid to the ground: a stage stands on a wider one. */
const solids = (bs: readonly planTypes.Building[]) => bs.flatMap((b) => b.tiers.map((t) => ({ ...t, top: t.y1 })));

const walks = (): planTypes.Rect[] => pavements().map((p) => pavementRect(p));

/** The height under which thing `i` is hidden (0: nothing of it is). */
const over0 = (under: ArrayLike<number>, i: number): number => Math.max(0, under[i] ?? 0);

/** The highest place of a building as it is built (m). */
function builtTop(b: planTypes.Building): number {
  const [ring] = massGeometries([b]);
  assert.exists(ring);
  ring.geometry.computeBoundingBox();
  return ring.geometry.boundingBox?.max.y ?? Infinity;
}

async function refresh(): Promise<void> {
  const { blocks, ts } = seenPlan(),
    things = [...blocks, ...ts],
    cells = groundCells(),
    under = hiddenUnder([...things.map((o) => rectOf(o)), ...cells, ...walks()], solids(blocks), pane(ACROSS, UP)),
    kept = {
      plan: planMark(blocks, ts),
      under: keptOf(things, under),
      ground: keptGround(under.slice(things.length)),
      pavements: keptPavements(under.slice(things.length + cells.length)),
    },
    { writeFileSync } = await vi.importActual<NodeFs>('node:fs'),
    { fileURLToPath } = await vi.importActual<NodeUrl>('node:url');
  writeFileSync(fileURLToPath(new URL('seen.data.json', import.meta.url)), `${JSON.stringify(kept, null, 2)}\n`);
}

describe.runIf(env['UPDATE_SEEN'] === '1')('the kept answer', () => {
  it('is made again', async () => {
    await expect(refresh()).resolves.toBeUndefined();
  }, 1_800_000);
});

describe.runIf(env['UPDATE_SEEN'] !== '1')('what the glass sees', () => {
  let plan: ReturnType<typeof seenPlan>;
  beforeAll(() => {
    plan = seenPlan();
  });

  it('is kept for this plan (else run this file with UPDATE_SEEN=1)', () => {
    expect(plan.seen).not.toBeNull();
  });

  it('hides no more than each corner and the middle of the glass allow', () => {
    const { blocks, ts, seen } = plan;
    assert.exists(seen);
    const things = [...blocks, ...ts],
      now = hiddenUnder(
        things.map((o) => rectOf(o)),
        solids(blocks),
        pane(3, 3),
      );
    const wrong = things.filter((o, i) => Math.min(seen.under(o), reachOf(o)) > over0(now, i));
    expect(wrong).toHaveLength(0);
  }, 120_000);

  it('hides most of the buildings, and none of the skyline', () => {
    const { blocks, seen } = plan;
    assert.exists(seen);
    const hidden = blocks.filter((b) => seen.under(b) > topOf(b));
    expect(hidden.length / blocks.length).toBeGreaterThan(0.75);
    expect(hidden.filter((b) => b.light !== undefined)).toHaveLength(0);
  });

  it('hides no more of the ground than each corner and the middle of the glass allow', () => {
    const { blocks, seen } = plan;
    assert.exists(seen);
    const cells = groundCells(),
      now = hiddenUnder([...cells, ...walks()], solids(blocks), pane(3, 3)),
      // (a hair inside its cell: a rect on the line reads the next cell too)
      inner = cells.map(({ x0, x1, z0, z1 }) => ({ x0: x0 + 0.1, x1: x1 - 0.1, z0: z0 + 0.1, z1: z1 - 0.1 })),
      over = (i: number): number => Math.max(1, over0(now, i) + 0.01),
      walksHidden = now.slice(cells.length).filter((_, k) => seen.hidesPavement(k));
    expect(inner.filter((r, i) => seen.hides(r, over(i)))).toHaveLength(0);
    expect(Math.min(...walksHidden)).toBeGreaterThan(CURB);
  }, 120_000);

  it('hides most of the pavements, and nothing off the cells it knows', () => {
    const { seen } = plan;
    assert.exists(seen);
    const all = pavements();
    expect(all.filter((_, k) => seen.hidesPavement(k)).length / all.length).toBeGreaterThan(0.75);
    expect(seen.hides({ x0: -1e4, x1: -1e4 + 1, z0: -5, z1: -4 }, 1)).toBe(false);
  });

  it('takes no building for lower than it is built (`reachOf`)', () => {
    const { blocks } = plan,
      byTop = [...new Map(blocks.map((b) => [`${b.crown} ${Math.round(topOf(b) / 8)}`, b])).values()];
    expect(byTop.filter((b) => builtTop(b) > reachOf(b))).toHaveLength(0);
  }, 60_000);

  it('drops a face that is turned from the whole glass, and one under the line', () => {
    const [eye] = GLASS;
    assert.exists(eye);
    // a triangle 100 m out, square to the way the glass looks
    const [x, y, z] = eye,
      near = toOutside(0, 0, GLASS_Z),
      far = toOutside(0, 0, GLASS_Z - 18_700),
      [dx, dz] = [far[0] - near[0], far[2] - near[2]],
      at = (side: number, up: number) => [x + 100 * dx - side * dz, y + up, z + 100 * dz + side * dx],
      face = [...at(-5, 0), ...at(5, 0), ...at(0, 5)];
    expect(shows(face, 0, 0)).toBe(true);
    expect(shows([...at(5, 0), ...at(-5, 0), ...at(0, 5)], 0, 0)).toBe(false);
    expect(shows(face, 0, y + 6)).toBe(false);
  });
});
