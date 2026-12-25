// A machine patched from one snapshot to the next stands as a machine built from the next (Build my PC builds no new machine for a stick, an
// M.2 drive or a card: `Machine3D.patch`).
import { describe, expect, it } from 'vitest';
import type { Mesh, Object3D } from 'three';

import { Game } from '@/worker/game/game';
import { BakeQueue } from '@/core/render/three/artlod';
import { findById, idOf } from '@/core/render/three/pick';
import { roomGeo } from '@/features/room/render/shell/room';
import { Chips3D } from './chips3d';
import { stepCovers } from './machine/covers';
import { Machine3D } from './machine3d';
import { quietCanvas } from './testutil';

type Snapshot = ReturnType<Game['snapshot']>;

/** More swaps of one stick than the machine keeps parts that went (`GRAVE_MAX`). */
const SWAPS = 26;

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

/** Returns `value` when it is present, otherwise `fallback`. */
function or<T>(value: T, fallback: NonNullable<T>): NonNullable<T> {
  if (value === undefined || value === null) {
    return fallback;
  }
  return value;
}

const isMesh = (o: unknown): o is Mesh => typeof o === 'object' && o !== null && 'isMesh' in o && o.isMesh === true;

quietCanvas();

const stage = (s: Snapshot): Machine3D =>
  new Machine3D(s, roomGeo(), { q: new BakeQueue(), chips: null, inRoom: false });

/** What a viewer sees: the meshes drawn, by the part (or socket) they belong to, and the tagged things a drop or a click finds. */
function shape(m: Machine3D): { parts: Record<string, string>; tagged: string[] } {
  m.root.updateMatrixWorld(true);
  const parts = new Map<string, { draws: number; verts: number }>(),
    tagged = new Set<string>();
  m.root.traverseVisible((o: Object3D) => {
    if (typeof o.userData['id'] === 'string') {
      tagged.add(o.userData['id']);
    }
    if (!isMesh(o)) {
      return;
    }
    const mesh = o;
    if (!(mesh.layers.mask & 1)) {
      return;
    }
    const k = or(idOf(o), 'case'),
      p = or(parts.get(k), { draws: 0, verts: 0 });
    p.draws++;
    p.verts += or(mesh.geometry.attributes['position']?.count, 0);
    parts.set(k, p);
  });
  // (the cables hang again and merge in their own order: their totals count)
  const out: Record<string, string> = {};
  for (const [k, p] of [...parts].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    out[k.startsWith('cable') ? 'cables' : k] = `${p.draws}/${p.verts}`;
  }
  return { parts: out, tagged: [...tagged].toSorted() };
}

const fresh = (g: Game) => shape(stage(g.snapshot()));

/** Fails the test when the game refused `what`. */
function ok<R extends { ok: boolean }>(r: R, what: string): asserts r is Extract<R, { ok: true }> {
  if (!r.ok) {
    throw new Error(`${what}: ${JSON.stringify(r)}`);
  }
}

/** Is `o` there, and seen: it and every parent visible? */
function shown(o: Object3D | null): boolean {
  for (let q = o; q; q = q.parent) {
    if (!q.visible) {
      return false;
    }
  }
  return o !== null;
}

function assert_takes_the_CPU_an_air_cooler_with_its_fan_and_a_h(): void {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
  const snap = () => g.snapshot();
  // (the maxed machine has a liquid loop: its pump goes, an air tower with a fan takes its seat; the hoses are the build's, not a patch's)
  for (const d of snap().devices.filter((x) => x.kind === 'radiator' || x.kind === 'cooler')) {
    ok(g.uninstall(d.id), 'out');
  }
  const tower = g.purchase('cooler1');
  ok(tower, 'buy');
  ok(g.install(tower.invId, 'cooler0'), 'tower');
  const fan = g.purchase('fan120');
  ok(fan, 'buy');
  ok(g.install(fan.invId, 'cooler0.fan0'), 'fan');
  const m = stage(snap());
  const same = (what: string) => {
    const got = shape(m),
      want = fresh(g);
    expect(
      got.tagged.filter((t) => !t.startsWith('cable')),
      `${what}: sockets`,
    ).toStrictEqual(want.tagged.filter((t) => !t.startsWith('cable')));
    // (a bare CPU socket is the board's own mesh in a build and an unseen drop box in a patch: the tag is the same, as `sockets` says)
    // (and the bare socket's gold contacts are one more draw of their own, where a build merges them into the board's)
    const { cpu0: _a, ...a } = got.parts,
      { cpu0: _b, ...b } = want.parts;
    if (what === 'cpu out') {
      delete a['case'];
      delete b['case'];
    }
    expect(a).toStrictEqual(b);
  };
  const step = (what: string, act: () => { ok: boolean }) => {
    ok(act(), what);
    expect(m.patch(snap(), roomGeo()), `${what}: a patch`).toBe(true);
    same(what);
  };
  const find = (kind: string, slot?: string) =>
    must(snap().devices.find((x) => x.kind === kind && (slot === undefined || x.slot === slot)));
  const gone: { id: string; spec: string; slot: string; inv: string }[] = [];
  const out = (kind: string, slot?: string) => {
    step(`${kind} out`, () => {
      const d = find(kind, slot),
        r = g.uninstall(d.id);
      if (r.ok) {
        gone.push({ id: d.id, spec: d.spec, slot: d.slot, inv: must(r.invId) });
      }
      return r;
    });
  };
  const back = () => {
    const u = must(gone.pop());
    step(`${u.spec} back`, () => g.install(u.inv, u.slot));
  };
  out('fan', 'cooler0.fan0');
  out('cooler');
  out('cpu');
  back();
  back();
  back();
  const sink = snap().devices.find((x) => x.kind === 'vrm-sink');
  if (sink) {
    out('fan', `${sink.slot}.fan0`);
    out('vrm-sink');
    back();
    back();
  }
}

function assert_leaves_no_id_on_a_host_it_built_again_a_lookup_f(): void {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
  const m = stage(g.snapshot());
  const fan = must(g.snapshot().devices.find((x) => x.kind === 'fan' && x.slot === 'vrm-sink0.fan0')),
    host = must(g.snapshot().devices.find((x) => x.slot === 'vrm-sink0'));
  // (the fan off and on again: the sink is built twice, its old copies stay hidden in the tree)
  const r = g.uninstall(fan.id);
  if (!r.ok) {
    throw new Error(r.reason);
  }
  expect(m.patch(g.snapshot(), roomGeo())).toBe(true);
  expect(g.install(must(r.invId), fan.slot).ok).toBe(true);
  expect(m.patch(g.snapshot(), roomGeo())).toBe(true);
  for (const d of g.snapshot().devices.filter((x) => x.slot.startsWith('vrm-sink0'))) {
    let n = 0;
    m.root.traverse((o) => {
      if (o.userData['id'] === d.id) {
        n++;
      }
    });
    expect(n, `${d.kind} ${d.id}: one object`).toBe(1);
    expect(shown(findById(m.root, d.id)), `${d.kind} ${d.id}: shown`).toBe(true);
  }
  expect(host.id).toBe(must(g.snapshot().devices.find((x) => x.slot === 'vrm-sink0')).id);
}

/** The tags with the cables' own left out. */
const sockets = (tags: string[]): string[] => tags.filter((x) => !x.startsWith('cable'));

/** The maxed game, and a machine built for it by `build`: each `step` changes the game, patches the machine and compares it with a new one. */
function patching(build: (s: Snapshot) => Machine3D) {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
    m = build(g.snapshot());
  const step = (what: string, act: () => { ok: boolean }): void => {
    ok(act(), what);
    expect(m.patch(g.snapshot(), roomGeo()), `${what}: a patch`).toBe(true);
    const got = shape(m),
      want = shape(build(g.snapshot()));
    expect(sockets(got.tagged), `${what}: sockets`).toStrictEqual(sockets(want.tagged));
    expect(got.parts, `${what}: parts`).toStrictEqual(want.parts);
  };
  const find = (pick: (d: Snapshot['devices'][number]) => boolean) => must(g.snapshot().devices.find((d) => pick(d)));
  /** The part out; gives what puts it back. */
  const out = (what: string, pick: (d: Snapshot['devices'][number]) => boolean): (() => void) => {
    const d = find(pick);
    let inv = '';
    step(`${what} out`, () => {
      const r = g.uninstall(d.id);
      inv = r.ok ? must(r.invId) : '';
      return r;
    });
    return (): void => {
      step(`${what} back`, () => g.install(inv, d.slot));
    };
  };
  return { g, m, out };
}

/** The game's machine, in the room, merged as it is drawn: the hoses rest in the cooler. */
const roomy = (s: Snapshot): Machine3D =>
  new Machine3D(s, roomGeo(), { q: new BakeQueue(), chips: null, inRoom: true, lod: false });

function assert_takes_the_loop_apart_and_puts_it_together(build: (s: Snapshot) => Machine3D): void {
  const { m, out } = patching(build);
  const loop = must(m.loop);
  const radiator = out('radiator', (d) => d.kind === 'radiator');
  expect(m.loop, 'no loop with no radiator').toBeNull();
  expect(m.hosePaths).toStrictEqual([]);
  const pump = out('pump', (d) => d.kind === 'cooler');
  pump();
  radiator();
  expect(must(m.loop).paths(), 'the hoses hang as they hung').toStrictEqual(loop.paths());
  expect(m.hosePaths).toStrictEqual(loop.paths());
}

function assert_puts_the_shroud_cover_back_at_its_seat(): void {
  const { m, out } = patching(stage);
  const cover = must(m.root.getObjectByName('psu-cover'));
  // (the way out leaves the cover off and out of sight: `coverOff`, `endMotion`)
  cover.position.z += 900;
  cover.visible = false;
  const back = out('supply', (d) => d.kind === 'psu');
  expect(cover.position.toArray()).toStrictEqual([0, 0, 0]);
  expect(cover.visible).toBe(true);
  back();
}

function assert_takes_a_case_fan_out_and_puts_it_back(side: string): void {
  const { out } = patching(roomy);
  out(`${side} fan`, (d) => d.kind === 'fan' && d.slot.startsWith(side))();
}

function assert_never_asks_for_a_build_however_many_parts_went(): void {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
    m = stage(g.snapshot()),
    stick = must(g.snapshot().devices.find((d) => d.kind === 'ram'));
  let { id } = stick;
  for (let i = 0; i < SWAPS; i++) {
    const r = g.uninstall(id);
    ok(r, 'out');
    expect(m.patch(g.snapshot(), roomGeo()), `out ${i}`).toBe(true);
    ok(g.install(must(r.invId), stick.slot), 'back');
    expect(m.patch(g.snapshot(), roomGeo()), `back ${i}`).toBe(true);
    ({ id } = must(g.snapshot().devices.find((d) => d.slot === stick.slot)));
  }
  // (the oldest is freed whole; none is left in the tree)
  const { graveyard } = m;
  expect(graveyard.length).toBeLessThan(SWAPS);
  expect(graveyard.every((o) => o.parent === null)).toBe(true);
}

function assert_leaves_the_cables_as_they_hang_for_a_stick(): void {
  const { m, out } = patching(stage);
  const { runsRev } = m;
  const back = out('stick', (d) => d.slot === 'dimm1');
  back();
  expect(m.runsRev, 'a stick touches no cable').toBe(runsRev);
  out('card', (d) => d.kind === 'nic');
  expect(m.runsRev, 'a card does').toBeGreaterThan(runsRev);
}

function assert_asks_for_a_build_for_another_case(): void {
  const s = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }).snapshot();
  const m = stage(s);
  expect(m.patch({ ...s, caseTier: s.caseTier + 1 }, roomGeo())).toBe(false);
}

function assert_takes_a_x_out_and_puts_it_back(kind: string): void {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
  // (the maxed machine has no GPU or NPU: one goes in first)
  if (kind === 'gpu' || kind === 'npu') {
    const b = g.purchase(`${kind}1`);
    if (b.ok) {
      g.install(b.invId, 'pcie0');
    }
  }
  const m = stage(g.snapshot());
  // (the first of the kind the game lets go: a drive with the OS on it stays)
  let d = null as ReturnType<Game['snapshot']>['devices'][number] | null,
    out = null as ReturnType<Game['uninstall']> | null;
  for (const x of g
    .snapshot()
    .devices.filter((v) => v.kind === kind && (kind !== 'storage' || v.slot.startsWith('m2')))) {
    const r = g.uninstall(x.id);
    if (r.ok) {
      d = x;
      out = r;
      break;
    }
  }
  if (!d || !out || !out.ok) {
    throw new Error(`the maxed machine lets no ${kind} go`);
  }
  expect(m.patch(g.snapshot(), roomGeo()), 'a patch for the removal').toBe(true);
  const gone = shape(m),
    want = fresh(g);
  // (the cables fall apart in their hanging: counts of the parts and the sockets are the test)
  expect(gone.tagged.filter((t) => !t.startsWith('cable'))).toStrictEqual(
    want.tagged.filter((t) => !t.startsWith('cable')),
  );
  expect(Object.keys(gone.parts)).toStrictEqual(Object.keys(want.parts));
  expect(gone.parts).toStrictEqual(want.parts);
  const back = g.install(must(out.invId), d.slot);
  expect(back.ok).toBe(true);
  expect(m.patch(g.snapshot(), roomGeo()), 'a patch for the fit').toBe(true);
  // (the cover of a card's slot slides off first)
  stepCovers(m, 1);
  const there = shape(m),
    built = fresh(g);
  expect(there.tagged.filter((t) => !t.startsWith('cable'))).toStrictEqual(
    built.tagged.filter((t) => !t.startsWith('cable')),
  );
  expect(there.parts).toStrictEqual(built.parts);
}

/** Is `o` a live face (`makeFace`, chipface3d.ts): a flat plane that writes no depth, drawn by the live layer? */
const isFace = (o: Object3D): boolean =>
  isMesh(o) &&
  o.geometry.type === 'PlaneGeometry' &&
  !Array.isArray(o.material) &&
  o.material.type === 'MeshBasicMaterial' &&
  !o.material.depthWrite;

/** The live faces in a machine's tree, the ones not drawn yet too: how many, and how many of them stand under something hidden (a part that went). */
function faces(m: Machine3D): { all: number; unseen: number } {
  let all = 0,
    unseen = 0;
  m.root.traverse((o) => {
    if (isFace(o)) {
      all++;
      unseen += shown(o.parent) ? 0 : 1;
    }
  });
  return { all, unseen };
}

/** The game's machine: in the room, with its live dies (`Chips3D`), as `world/follow.ts` builds and patches it. */
const inGame = (s: Snapshot): Machine3D =>
  new Machine3D(s, roomGeo(), { q: new BakeQueue(), chips: new Chips3D(), inRoom: true, merge: false, lod: false });

function assert_keeps_the_live_faces_in_line_with_the_parts(kind: string): void {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true });
  // (the maxed machine has no GPU: one goes in first)
  if (kind === 'gpu') {
    const b = g.purchase('gpu1');
    ok(b, 'buy');
    ok(g.install(b.invId, 'pcie0'), 'gpu in');
  }
  const m = inGame(g.snapshot()),
    before = faces(m),
    part = must(g.snapshot().devices.find((d) => d.kind === kind));
  const out = g.uninstall(part.id);
  ok(out, `${kind} out`);
  expect(m.patch(g.snapshot(), roomGeo()), 'out: a patch').toBe(true);
  const without = faces(inGame(g.snapshot()));
  // (the faces of the part that went are gone with it: none stands on its hidden root, as on a machine built without the part)
  expect(faces(m)).toStrictEqual(without);
  expect(without.all).toBeLessThan(before.all);
  ok(g.install(must(out.invId), part.slot), `${kind} back`);
  expect(m.patch(g.snapshot(), roomGeo()), 'back: a patch').toBe(true);
  expect(faces(m)).toStrictEqual(before);
}

describe("the game's machine patched, with its live dies", () => {
  it.each(['gpu', 'nic'])(
    'takes the live faces of a %s out with it, and the card that comes back brings its own',
    (kind) => {
      expect.hasAssertions();
      assert_keeps_the_live_faces_in_line_with_the_parts(kind);
    },
    60_000,
  );
});

describe('a patched machine stands as a built one', () => {
  it.each(['ram', 'storage', 'gpu', 'npu', 'nic'])(
    'takes a %s out and puts it back',
    (kind) => {
      expect.hasAssertions();
      assert_takes_a_x_out_and_puts_it_back(kind);
    },
    60_000,
  );

  it('takes the CPU, an air cooler with its fan and a heat sink out and puts them back', () => {
    expect.hasAssertions();
    assert_takes_the_CPU_an_air_cooler_with_its_fan_and_a_h();
  });

  it('leaves no id on a host it built again: a lookup finds the shown one', () => {
    expect.hasAssertions();
    assert_leaves_no_id_on_a_host_it_built_again_a_lookup_f();
  }, 60_000);

  it.each([
    ['on the stage', stage],
    ['in the room', roomy],
  ])(
    'takes a radiator and a pump out and puts them back, their hoses with them, %s',
    (_where, build) => {
      expect.hasAssertions();
      assert_takes_the_loop_apart_and_puts_it_together(build);
    },
    180_000,
  );

  it.each(['rear', 'top', 'front'])(
    'takes a case fan out of its %s mount and puts it back',
    (side) => {
      expect.hasAssertions();
      assert_takes_a_case_fan_out_and_puts_it_back(side);
    },
    60_000,
  );

  it("puts the shroud's cover back at its seat after the supply", () => {
    expect.hasAssertions();
    assert_puts_the_shroud_cover_back_at_its_seat();
  }, 60_000);

  it('never asks for a build, however many parts went', () => {
    expect.hasAssertions();
    assert_never_asks_for_a_build_however_many_parts_went();
  }, 60_000);

  it('leaves the cables as they hang for a stick', () => {
    expect.hasAssertions();
    assert_leaves_the_cables_as_they_hang_for_a_stick();
  }, 60_000);

  it('asks for a build for another case', () => {
    expect.hasAssertions();
    assert_asks_for_a_build_for_another_case();
  }, 60_000);
});
