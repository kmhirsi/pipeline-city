// The parts that go in and come out of the game's machine (`partplay.ts`): which play, in what turn, what waits for the programs to link, and
// what a change undone or cut short leaves standing.
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import type { Program } from '@/core/render/three/compile';
import { dev } from '@/core/ui/testdata';
import type { DeviceSnap } from '@/worker/game/types';
import { PSU_BODY, PSU_COVER } from '../basement3d';
import { boardOf, changeOf, few } from './change';
import type * as changeTypes from './change';
import { arrive, callOff, finish, landed, leave, moving, newMoves, stepMoves } from './partplay';
import type * as partplayTypes from './partplay';

type Object3D = threeTypes.Object3D;
type Change = changeTypes.Change;
type Link = partplayTypes.Link;

const TIERS = { boardTier: 0, caseTier: 0 };
const cpu = dev({ id: 'dev1', spec: 'cpu0', kind: 'cpu', slot: 'cpu0' }),
  ram = dev({ id: 'dev2', spec: 'ram0', kind: 'ram', slot: 'dimm0' }),
  ram2 = dev({ id: 'dev3', spec: 'ram0', kind: 'ram', slot: 'dimm1' }),
  psu = dev({ id: 'dev4', spec: 'psu0', kind: 'psu', slot: 'atx0' });

/** A machine as the motions read it: a part's object by its id (the supply's unit by its name, in a group with no id), a DIMM socket's latches. */
function host(devs: readonly DeviceSnap[]) {
  const root = new Group(),
    objs = new Map<string, Object3D>(),
    latch = new Group(),
    socket = new Group();
  latch.userData['latchEnd'] = 1;
  socket.userData['dimm'] = 'dimm0';
  socket.add(latch);
  root.add(socket);
  for (const d of devs) {
    const o = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
    if (d.kind === 'psu') {
      const unit = new Group(),
        cover = new Group();
      o.name = PSU_BODY;
      cover.name = PSU_COVER;
      unit.add(o);
      root.add(unit, cover);
      objs.set(d.id, unit);
      objs.set('cover', cover);
    } else {
      o.userData['id'] = d.id;
      root.add(o);
      objs.set(d.id, o);
    }
  }
  const of = (id: string): Object3D => {
    const o = objs.get(id);
    if (!o) {
      throw new Error(`no object for ${id}`);
    }
    return o;
  };
  return { root, of, latch, holdDetail: vi.fn<(held: readonly Object3D[]) => void>() };
}

/** Programs that link when the test says so, and the objects each call asked them for. */
function linker(ready = true) {
  const state = { ready },
    asked: Object3D[][] = [];
  const link: Link = (objs): Program[] => {
    asked.push([...objs]);
    return [{ isReady: () => state.ready }];
  };
  return { state, asked, link };
}

const at = (devs: readonly DeviceSnap[], change: Change, key = 'next') => ({
  key,
  change,
  board: boardOf(devs, TIERS),
});

/** The material a part's mesh draws with. */
function materialOf(o: Object3D): unknown {
  if (!(o instanceof Mesh)) {
    throw new TypeError('expected a mesh');
  }
  return o.material;
}

/** Steps the motions until none moves; gives how often a way out ended (`stepMoves` said so). */
function run(mv: ReturnType<typeof newMoves>): number {
  let outs = 0;
  for (let i = 0; i < 2000 && moving(mv); i++) {
    outs += stepMoves(mv, 0.05) ? 1 : 0;
  }
  expect(moving(mv)).toBe(false);
  return outs;
}

describe('the change between the machine shown and a snapshot', () => {
  it('names the parts that went and came by their spec and socket, as the key of the machine does', () => {
    const moved = dev({ ...ram, id: 'dev9', slot: 'dimm1' }),
      same = dev({ ...cpu, id: 'dev8' });
    const change = changeOf([cpu, ram], [same, moved]);
    expect(change.gone).toStrictEqual([ram]);
    expect(change.came).toStrictEqual([moved]);
  });

  it('fits a motion only when a few parts change', () => {
    expect(few({ gone: [ram], came: [ram2] })).toBe(true);
    expect(few({ gone: [], came: [cpu, ram, ram2, psu] })).toBe(true);
    expect(few({ gone: [cpu, ram, ram2], came: [psu, cpu] })).toBe(false);
  });

  it('gives the board the motions read: the tiers and the fitted parts', () => {
    expect(boardOf([ram], { boardTier: 2, caseTier: 3 })).toStrictEqual({
      tier: 2,
      caseTier: 3,
      nextId: 0,
      devices: [{ id: 'dev2', spec: 'ram0', slot: 'dimm0' }],
    });
  });
});

describe('a part that goes', () => {
  it('stands at its seat until its see-through programs have linked, then plays out, and the machine follows once', () => {
    const m = host([cpu, ram]),
      mv = newMoves(),
      l = linker(false),
      change = changeOf([cpu, ram], [cpu]);
    expect(leave(mv, m, { ...at([cpu, ram], change), link: l.link })).toBe(true);
    expect(l.asked).toStrictEqual([[m.of('dev2')]]);
    expect(m.holdDetail).toHaveBeenLastCalledWith([m.of('dev2')]);
    expect(stepMoves(mv, 0.05)).toBe(false);
    expect(mv.anims).toHaveLength(0);
    expect(m.of('dev2').position.z).toBe(0);
    l.state.ready = true;
    expect(stepMoves(mv, 0.05)).toBe(false);
    expect(mv.anims).toHaveLength(1);
    // (the same snapshot again while it plays: it plays on)
    expect(leave(mv, m, { ...at([cpu, ram], change), link: l.link })).toBe(true);
    expect(l.asked).toHaveLength(1);
    expect(run(mv)).toBe(1);
    expect(m.of('dev2').visible).toBe(false);
    expect(m.latch.rotation.x).toBeCloseTo(0.5);
    // (the frame asks the machine to follow: the way out is done, so it follows now)
    expect(leave(mv, m, { ...at([cpu, ram], change), link: l.link })).toBe(false);
    expect(mv.outKey).toBe('');
  });

  it('stands at its seat again when the change is undone before the machine followed', () => {
    const m = host([cpu, ram]),
      mv = newMoves(),
      change = changeOf([cpu, ram], [cpu]);
    leave(mv, m, { ...at([cpu, ram], change), link: linker().link });
    expect(run(mv)).toBe(1);
    expect(m.of('dev2').visible).toBe(false);
    // (it comes in again from where it left, and no machine is to follow)
    callOff(mv);
    expect(mv.outKey).toBe('');
    stepMoves(mv, 0.2);
    expect(m.of('dev2').visible).toBe(true);
    expect(run(mv)).toBe(0);
    expect(m.of('dev2').position.z).toBe(0);
    expect(m.latch.rotation.x).toBeCloseTo(0);
    expect(m.holdDetail).toHaveBeenLastCalledWith([]);
    // (nothing was on its way: a call with no way out changes nothing)
    m.of('dev2').visible = false;
    callOff(mv);
    expect(m.of('dev2').visible).toBe(false);
  });

  it('does not play when none goes, when the part is not in the machine, or when many parts change at once', () => {
    const m = host([cpu, ram, ram2]),
      mv = newMoves(),
      { link } = linker(),
      monitor = dev({ id: 'dev7', spec: 'display0', kind: 'display', slot: 'desk0' });
    const none = changeOf([cpu], [cpu, ram]),
      away = changeOf([monitor], []);
    expect(leave(mv, m, { ...at([cpu], none), link })).toBe(false);
    expect(leave(mv, m, { ...at([monitor], away), link })).toBe(false);
    const many = { gone: [cpu, ram, ram2], came: [psu, monitor] };
    expect(leave(mv, m, { ...at([cpu, ram, ram2], many), link })).toBe(false);
    expect(moving(mv)).toBe(false);
    expect(m.of('dev2').visible).toBe(true);
  });

  it("takes a power supply's shroud cover off first", () => {
    const m = host([psu]),
      mv = newMoves();
    leave(mv, m, { ...at([psu], changeOf([psu], [])), link: linker().link });
    expect(mv.anims[0]?.kind).toBe('shroud');
    expect(mv.queue).toHaveLength(1);
    expect(run(mv)).toBe(1);
    expect(m.of('cover').visible).toBe(false);
    expect(m.of('dev4').visible).toBe(false);
  });
});

describe('a part that came', () => {
  it('stands hidden, its socket open, until its programs have linked; then plays in and ends at its seat', () => {
    const m = host([cpu, ram]),
      mv = newMoves(),
      l = linker(false),
      change = changeOf([cpu], [cpu, ram]);
    arrive(mv, m, { ...at([cpu, ram], change), link: l.link });
    expect(l.asked).toStrictEqual([[m.of('dev2')]]);
    expect(m.of('dev2').visible).toBe(false);
    expect(m.latch.rotation.x).toBeCloseTo(0.5);
    expect(stepMoves(mv, 0.05)).toBe(false);
    expect(m.of('dev2').visible).toBe(false);
    l.state.ready = true;
    stepMoves(mv, 0.05);
    expect(m.of('dev2').visible).toBe(true);
    expect(m.of('dev2').position.z).toBeGreaterThan(1000);
    expect(run(mv)).toBe(0);
    expect(m.of('dev2').position.z).toBe(0);
    expect(m.latch.rotation.x).toBeCloseTo(0);
    expect(m.holdDetail).toHaveBeenLastCalledWith([]);
    expect(mv.on).toBeNull();
  });

  it('waits for the side panel to swing clear, as a step of a Build my PC job does', () => {
    const m = { ...host([cpu, ram]), doorClear: false },
      mv = newMoves();
    arrive(mv, m, at([cpu, ram], changeOf([cpu], [cpu, ram])));
    expect(stepMoves(mv, 0.05)).toBe(false);
    expect(mv.anims).toHaveLength(0);
    expect(moving(mv)).toBe(true); // (it waits its turn: the frame holds the panel open meanwhile)
    expect(m.of('dev2').visible).toBe(false);
    m.doorClear = true;
    stepMoves(mv, 0.05);
    expect(mv.anims).toHaveLength(1);
    expect(m.of('dev2').visible).toBe(true);
  });

  it('plays one part after the other', () => {
    const m = host([cpu, ram]),
      mv = newMoves();
    arrive(mv, m, at([cpu, ram], changeOf([], [cpu, ram])));
    expect(mv.anims).toHaveLength(1);
    expect(mv.queue).toHaveLength(1);
    expect(m.of('dev1').visible).toBe(true);
    expect(m.of('dev2').visible).toBe(false);
    run(mv);
    expect(m.of('dev2').visible).toBe(true);
  });

  it('shows at once when many parts change (a save loaded, a preset)', () => {
    const m = host([cpu, ram, ram2, psu]),
      mv = newMoves(),
      gpu = dev({ id: 'dev6', spec: 'gpu0', kind: 'gpu', slot: 'pcie0' });
    arrive(mv, m, at([cpu, ram, ram2, psu, gpu], { gone: [], came: [cpu, ram, ram2, psu, gpu] }));
    expect(moving(mv)).toBe(false);
    expect(m.of('dev2').visible).toBe(true);
  });

  it("takes a power supply's shroud cover off before the supply goes in, then puts it back on", () => {
    const m = host([psu]),
      mv = newMoves();
    arrive(mv, m, at([psu], changeOf([], [psu])));
    expect(m.of('cover').visible).toBe(true);
    expect(m.of('dev4').visible).toBe(false);
    expect(mv.anims[0]).toMatchObject({ kind: 'shroud', dir: 'out' });
    stepMoves(mv, 5);
    expect(m.of('cover').visible).toBe(false);
    expect(mv.anims[0]?.kind).toBe('psu');
    run(mv);
    expect(m.of('cover').visible).toBe(true);
    expect(m.of('cover').position.toArray()).toStrictEqual([0, 0, 0]);
    expect(m.of('dev4').visible).toBe(true);
  });

  it('holds the cover off when an old supply just came out: it is off already', () => {
    const psu2 = dev({ id: 'dev8', spec: 'psu1', kind: 'psu', slot: 'atx0' }),
      m = host([psu2]),
      mv = newMoves();
    arrive(mv, m, at([psu2], changeOf([psu], [psu2])));
    expect(m.of('cover').visible).toBe(false);
    expect(mv.anims[0]?.kind).toBe('psu');
    run(mv);
    expect(m.of('cover').position.toArray()).toStrictEqual([0, 0, 0]);
  });

  it('turns back where it is when it is taken out again on its way in', () => {
    const m = host([cpu, ram]),
      mv = newMoves(),
      out = { ...at([cpu, ram], changeOf([cpu, ram], [cpu]), 'gone'), link: linker().link };
    arrive(mv, m, at([cpu, ram], changeOf([cpu], [cpu, ram])));
    stepMoves(mv, 0.3);
    const { z } = m.of('dev2').position;
    expect(leave(mv, m, out)).toBe(true);
    expect(mv.outKey).toBe('gone');
    stepMoves(mv, 0.01);
    expect(Math.abs(m.of('dev2').position.z - z)).toBeLessThan(150);
    expect(run(mv)).toBe(1);
    expect(m.of('dev2').visible).toBe(false);
    expect(leave(mv, m, out)).toBe(false);
  });

  it('ends its way quickly when another change waits, and the machine then follows', () => {
    const m = host([cpu, ram]),
      slow = host([cpu, ram]),
      mv = newMoves(),
      alone = newMoves(),
      out = { ...at([cpu, ram], changeOf([cpu, ram], [ram]), 'gone'), link: linker().link };
    arrive(mv, m, at([cpu, ram], changeOf([cpu], [cpu, ram])));
    arrive(alone, slow, at([cpu, ram], changeOf([cpu], [cpu, ram])));
    expect(leave(mv, m, out)).toBe(true);
    expect(mv.outKey).toBe('');
    stepMoves(mv, 0.1);
    stepMoves(alone, 0.1);
    expect(m.of('dev2').position.z).toBeLessThan(slow.of('dev2').position.z);
    expect(run(mv)).toBe(1);
    expect(m.of('dev2').position.z).toBe(0);
    expect(mv.rush).toBe(false);
    // (the frame asks again: the CPU goes now)
    expect(leave(mv, m, out)).toBe(true);
    expect(mv.anims[0]?.kind).toBe('cpu');
  });

  it('ends the motions of the machine before it: a new machine cuts them short', () => {
    const m = host([cpu, ram]),
      mv = newMoves();
    arrive(mv, m, at([cpu, ram], changeOf([], [cpu, ram])));
    stepMoves(mv, 0.05);
    finish(mv);
    expect(moving(mv)).toBe(false);
    expect(m.of('dev1').position.z).toBe(0);
    expect(m.of('dev2').visible).toBe(true);
    expect(m.of('dev2').position.z).toBe(0);
    expect(materialOf(m.of('dev2'))).toBeInstanceOf(MeshStandardMaterial);
  });
});

describe('a new machine that takes the place of the old one', () => {
  it('plays the parts it came with; another machine only ends the old motions', () => {
    const old = host([cpu, ram]),
      next = host([cpu, psu]),
      mv = newMoves();
    leave(mv, old, { ...at([cpu, ram], changeOf([cpu, ram], [cpu, psu])), link: linker().link });
    mv.next = { m: next, ...at([cpu, psu], changeOf([cpu, ram], [cpu, psu])) };
    landed(mv, next);
    expect(mv.next).toBeNull();
    expect(mv.on).toBe(next);
    expect(mv.outKey).toBe('');
    expect(old.of('dev2').visible).toBe(false); // (its way out ended with the old machine)
    expect(mv.anims[0]?.kind).toBe('shroud');
    landed(mv, old);
    expect(moving(mv)).toBe(false);
    expect(next.of('dev4').visible).toBe(true);
  });
});
