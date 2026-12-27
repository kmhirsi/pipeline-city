// A new board or a new case in the game: what leaves, what the side panel does meanwhile, and what is no move of the shell at all.
import { assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene } from 'three';
import type * as threeTypes from 'three';
import { dev, snap } from '@/core/ui/testdata';
import { atDetail } from './build';
import { newHeld } from './held';
import { callOff, moving, stepMoves } from './partplay';
import { shellArrives, shellAsks, shellLeaves, shellShut } from './shellmove';
import type * as shellmoveTypes from './shellmove';
import type * as worldTypes from './world';

type Core = worldTypes.Core;
type ShellBuild = shellmoveTypes.ShellBuild;
type Object3D = threeTypes.Object3D;

/** What each build is once its first slice has run: ready at once, unless a test says else. */
const made = vi.hoisted<{ state: 'builds' | 'built' | 'failed' }>(() => ({ state: 'built' }));

vi.mock<Record<string, unknown>>(import('./shellmake'), () => ({
  makeShell: async (_: Core, { b }: { b: ShellBuild }): Promise<void> => {
    b.state = made.state;
    await Promise.resolve();
  },
}));

const isCore = (x: unknown): x is Core => typeof x === 'object' && x !== null && 'held' in x && 'stage' in x;

/** Is the change made now, with a way in to play? */
const isShell = (x: shellmoveTypes.Shell | 'wait'): x is NonNullable<shellmoveTypes.Shell> =>
  x !== null && x !== 'wait';

const box = (): Mesh => new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());

/** A machine as the shell's move reads it. */
function machine() {
  const shell = box(),
    board = box(),
    wires = new Group(),
    root = new Group();
  wires.add(box());
  root.add(shell, board, wires);
  return {
    shown: 'machine',
    devs: [dev({ id: 'dev1', spec: 'cpu0', kind: 'cpu', slot: 'cpu0' })],
    root,
    wires,
    caseRoots: [shell] as Object3D[],
    boardRoots: (): Object3D[] => [board],
    holdDetail: vi.fn<(objs: readonly Object3D[]) => void>(),
    doorT: 1,
    doorClear: true,
    shell,
    board,
  };
}

/** The world with a machine in a room of the key `2|2|high`. */
function world() {
  const m = machine(),
    scene = new Scene(),
    held = Object.assign(newHeld(), {
      machine: m,
      roomKey: '2|2|high',
      at: atDetail({ tier: 2, caseTier: 2 }),
      warmed: true,
      inGame: true,
    });
  scene.add(m.root);
  const c: unknown = { held, stage: { scene, renderer: {}, camera: {}, demand: { ask: vi.fn<() => void>() } } };
  assert(isCore(c));
  return { c, m };
}

/** The game's snapshot after the swap: the same parts, in other sockets. */
const after = (spec = 'cpu0') => snap({ devices: [dev({ id: 'dev1', spec, kind: 'cpu', slot: 'cpu9' })] });

/** Plays the queue on for `s` seconds; how many times it asked for the new machine. */
function play(c: Core, s: number): number {
  let asked = 0;
  for (let t = 0; t < s; t += 1 / 60) {
    asked += stepMoves(c.held.moves, 1 / 60) ? 1 : 0;
  }
  return asked;
}

describe('a new board', () => {
  let { c, m } = world();
  beforeEach(() => {
    ({ c, m } = world());
  });

  it('lifts out with its cables faded before the room changes, the case in its place and the panel open', () => {
    expect(shellLeaves(c, after(), '1|2|high')).toBe('wait');
    expect(shellLeaves(c, after(), '1|2|high')).toBe('wait'); // (the next snapshots wait too)
    expect(shellShut(c)).toBe(false);
    expect(play(c, 0.5)).toBe(0);
    expect(m.board.position.z).toBeGreaterThan(0);
    expect(m.shell.position.z).toBe(0);
    expect(m.wires.position.z).toBe(0);
    expect(play(c, 5)).toBe(1);
    expect([m.board.visible, m.wires.visible, m.shell.visible]).toStrictEqual([false, false, true]);
  });

  it('comes in on the new machine: out of sight at first, at its seat at the end', () => {
    shellLeaves(c, after(), '1|2|high');
    play(c, 5);
    const arrive = shellLeaves(c, after(), '1|2|high');
    assert(isShell(arrive));
    expect([arrive.build === c.held.build, arrive.whole]).toStrictEqual([true, false]);
    const next = machine();
    Object.assign(c.held, { machine: next, roomKey: '1|2|high', at: atDetail({ tier: 1, caseTier: 2 }) });
    c.held.moves.outKey = '';
    shellArrives(c, arrive);
    expect(next.board.position.z).toBeGreaterThan(1000);
    expect(play(c, 5)).toBe(0);
    expect(moving(c.held.moves)).toBe(false);
    expect([next.board.position.z, next.board.visible, next.wires.visible]).toStrictEqual([0, true, true]);
  });

  it('turns back to its seat when the swap is undone on the way', () => {
    shellLeaves(c, after(), '1|2|high');
    play(c, 1);
    callOff(c.held.moves);
    expect(m.board.position.z).toBeGreaterThan(0);
    expect(play(c, 5)).toBe(0);
    expect([m.board.position.z, m.board.visible, m.wires.visible]).toStrictEqual([0, true, true]);
    expect(moving(c.held.moves)).toBe(false);
  });
});

describe('a new case', () => {
  it('leaves as one piece, once its side panel stands shut', () => {
    const { c, m } = world();
    expect(shellLeaves(c, after(), '2|3|high')).toBe('wait');
    expect(shellShut(c)).toBe(true);
    play(c, 1);
    expect(m.shell.position.z).toBe(0); // (the panel is still open)
    m.doorT = 0;
    expect(play(c, 5)).toBe(1);
    expect([m.shell.visible, m.board.visible, m.wires.visible]).toStrictEqual([false, false, false]);
    expect(m.shell.position.z).toBe(m.board.position.z);
  });

  it('plays too when a part does not fit the new case and stays behind', () => {
    const { c } = world();
    expect(shellLeaves(c, snap({ devices: [] }), '2|3|high')).toBe('wait');
  });
});

describe('while the new one is built beside the old one', () => {
  beforeEach(() => {
    made.state = 'builds';
    return () => {
      made.state = 'built';
    };
  });

  it('holds the old one at its seat until the new one is ready', () => {
    const { c, m } = world();
    expect(shellLeaves(c, after(), '1|2|high')).toBe('wait');
    expect([shellAsks(c), moving(c.held.moves), m.board.visible]).toStrictEqual([false, false, true]);
    assert(c.held.build);
    c.held.build.state = 'built';
    expect(shellAsks(c)).toBe(true);
    expect(shellLeaves(c, after(), '1|2|high')).toBe('wait');
    expect([shellAsks(c), moving(c.held.moves)]).toStrictEqual([false, true]); // (it is on its way out)
  });

  it('follows the last change: a build for an earlier one is dropped', () => {
    const { c } = world();
    shellLeaves(c, after(), '1|2|high');
    const first = c.held.build;
    shellLeaves(c, after(), '1|2|high');
    expect(c.held.build).toBe(first);
    shellLeaves(c, after(), '2|3|high');
    expect([first?.state, c.held.build?.key, c.held.build?.whole]).toStrictEqual(['dropped', '2|3|high', true]);
  });

  it('takes a part that is fitted meanwhile into the next build', () => {
    const { c } = world();
    shellLeaves(c, after(), '1|2|high');
    const first = c.held.build;
    expect(shellLeaves(c, after('cpu1'), '1|2|high')).toBe('wait');
    expect([first?.state, c.held.build?.state]).toStrictEqual(['dropped', 'builds']);
  });

  it('drops the build when the swap is undone', () => {
    const { c } = world();
    shellLeaves(c, after(), '1|2|high');
    const first = c.held.build;
    expect(shellLeaves(c, after(), '2|2|high')).toBeNull();
    expect([first?.state, c.held.build]).toStrictEqual(['dropped', null]);
  });

  it('shows the change at once when the build fails', () => {
    made.state = 'failed';
    const { c } = world();
    expect(shellLeaves(c, after(), '1|2|high')).toBeNull();
    expect([c.held.build, moving(c.held.moves)]).toStrictEqual([null, false]);
  });
});

describe('no move of the shell', () => {
  it.each([
    { what: 'a save with other parts', key: '1|2|high', spec: 'cpu1', held: {} },
    { what: 'a game that starts or a save loaded', key: '1|2|high', spec: 'cpu0', held: { inGame: false } },
    { what: 'other graphics', key: '2|2|low', spec: 'cpu0', held: {} },
    { what: 'a picture not drawn yet', key: '1|2|high', spec: 'cpu0', held: { warmed: false } },
    { what: 'the dev preview', key: '1|2|high', spec: 'cpu0', held: { preview: { board: 1, case: 2 } } },
  ])('shows $what at once', ({ key, spec, held }) => {
    const { c } = world();
    Object.assign(c.held, held);
    expect(shellLeaves(c, after(spec), key)).toBeNull();
    expect(moving(c.held.moves)).toBe(false);
  });
});
