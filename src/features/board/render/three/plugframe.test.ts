// A scripted pull of a plug, frame by frame (plughand3d.ts): out of its socket, let go, and at rest on its cable.
import { describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import * as contacts from '@/app/audio/contacts';
import { must } from '@/core/render/must';
import { dist } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import type { CableRig } from './cablerig3d';
import { PlugHand } from './plughand3d';
import type { HandHost } from './plughandtypes';
import { snapsAt } from './plugmotion';

type V3 = ropeTypes.V3;

/** A two-strand lead out of a grommet at the origin into a socket 600 up and 300 out, which it pulls out of along +z. `engage`: how long its plug is. */
function rigOf(engage: number): CableRig {
  const fixed: ropeTypes.RopeEnd[] = [
    { at: [-40, 0, 0], dir: [0, 0, 1] },
    { at: [40, 0, 0], dir: [0, 0, 1] },
  ];
  const strands: ropeTypes.RopeEnd[] = [
    { at: [-40, 600, 360], dir: [0, 0, 1] },
    { at: [40, 600, 360], dir: [0, 0, 1] },
  ];
  return {
    id: 'x',
    name: 'the socket',
    target: null,
    look: { r: 10, base: '#000000', accent: null },
    env: { planes: [], solids: [] },
    fixed,
    model: () => ({ root: new Group(), strands }),
    seat: { at: [0, 600, 300], axis: [0, 0, 1] },
    canSeat: true,
    engage,
    seated: (ex) => ex.map((e): V3[] => [[e.at[0], 0, 0], [e.at[0], 0, 700], [e.at[0], 600, 1000], e.at]),
    deck: { n: [0, 0, 1], d: 0 },
    n: 16,
    stiff: 0.5,
    lead: 25,
  };
}

/** A hand on a machine that has this cable alone, over a canvas of 200 by 200 px. */
function handOn(
  rig: CableRig,
  connected: boolean,
  told: Partial<Pick<HandHost, 'connect' | 'disconnect'>> = {},
): PlugHand {
  const snap = { cables: [{ id: 'x', connected }] };
  const machine = {
    root: new Group(),
    rest: new Map(),
    rig: () => rig,
    cableGroup: () => new Group(),
    setCable: vi.fn<() => void>(),
    isHeldBack: () => false,
  };
  const host: HandHost = {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the hand reads only these of the machine
    machine: () => machine as unknown as ReturnType<HandHost['machine']>,
    snapshot: () => snap,
    toast: vi.fn<HandHost['toast']>(),
    disconnect: (id) => {
      told.disconnect?.(id);
      snap.cables = [{ id: 'x', connected: false }];
    },
    ...(told.connect ? { connect: told.connect } : {}),
  };
  const box = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the hand reads only the canvas' box
  return new PlugHand(host, box as unknown as HTMLCanvasElement);
}

/** Pull the plug out by script at `fps`: where it is each frame until the hand is done. */
function pulled(fps: number, engage = 60): V3[] {
  const hand = handOn(rigOf(engage), true),
    cam = new PerspectiveCamera(),
    path: V3[] = [];
  void hand.pullOut('x');
  while (hand.kind !== null && path.length < fps * 5) {
    const { x, y, z } = must(hand.root.children[0], 'the plug').position;
    path.push([x, y, z]);
    hand.frame(1 / fps, cam);
  }
  return path;
}

/** Where the plug in the hand is after each of `n` frames, at 60 a second. */
function framesOf(hand: PlugHand, n: number): V3[] {
  const cam = new PerspectiveCamera();
  return Array.from({ length: n }, () => {
    hand.frame(1 / 60, cam);
    const { x, y, z } = must(hand.root.children[0], 'the plug').position;
    return [x, y, z];
  });
}

/** The plug's speeds (units a second) from frame to frame. */
const speeds = (path: readonly V3[], fps: number): number[] =>
  path.slice(1).map((p, i) => dist(p, must(path[i], 'the frame before')) * fps);

describe('a plug let go on its cable', () => {
  it.each([30, 60, 144])('falls from where it is, with no jump, at %i frames a second', (fps) => {
    const path = pulled(fps);
    // (a plug that drops 2500 units on its cable tops out at about 13,000 a second; one frame's jump there was 180,000)
    expect(Math.max(...speeds(path, fps))).toBeLessThan(15_000);
    // (out, up, and no wait for the last swing of its cable)
    expect(path.length / fps).toBeLessThan(1.5);
  });

  it('falls the same way at every frame rate', () => {
    const slow = must(pulled(60).at(-1), 'the end'),
      fast = must(pulled(240).at(-1), 'the end');
    expect(dist(slow, fast)).toBeLessThan(40);
  });

  it('comes to rest smoothly: no speed is left when the hand gives it back', () => {
    const last = speeds(pulled(240), 240).slice(-24);
    expect(Math.max(...last)).toBeLessThan(150);
  });

  it('goes home with no snap when it did not come free', () => {
    const hand = handOn(rigOf(600), true);
    hand.grab('x', 100, 100);
    hand.move(135, 100, null);
    const out = framesOf(hand, 21);
    hand.release(135, 100, false);
    const home = speeds([...out.slice(-1), ...framesOf(hand, 16)], 60);
    // (it is about 270 units out, let go over 0.24 s: a mean of 1,100 a second, and a slow start)
    expect(must(home[0], 'the first step')).toBeLessThan(400);
    expect(Math.max(...home)).toBeLessThan(2000);
  });

  it('lifts a long plug a little clear of its socket, not three times its length', () => {
    const far = Math.max(...pulled(60, 900).map((p) => p[2]));
    expect(far).toBeLessThan(300 + 900 + 520);
  });
});

/** What is reported while `act` runs. */
function heard(act: () => void): contacts.Contact[] {
  const out: contacts.Contact[] = [];
  contacts.hearContacts((c) => {
    out.push(c);
  });
  act();
  contacts.hearContacts(null);
  return out;
}

const frames = (hand: PlugHand, n: number): void => {
  for (let i = 0; i < n; i++) {
    hand.frame(1 / 60, new PerspectiveCamera());
  }
};
const plug = (at: string) => ({ what: 'plug', cable: 'x', at });

describe('what is heard of a plug', () => {
  it.each([30, 60, 144])('is that it comes out, then that it lies, once each, at %i frames a second', (fps) => {
    expect(
      heard(() => {
        pulled(fps);
      }),
    ).toStrictEqual([plug('out'), plug('lie')]);
  });

  it('is that it goes home again when it did not come free', () => {
    const hand = handOn(rigOf(600), true);
    const all = heard(() => {
      hand.grab('x', 100, 100);
      hand.move(135, 100, null);
      frames(hand, 21);
      hand.release(135, 100, false);
      frames(hand, 40);
    });
    expect(all).toStrictEqual([plug('in')]);
  });

  it('is that it is home as it is pushed in, before the sim hears of it', () => {
    const told: string[] = [];
    const hand = handOn(rigOf(60), false, {
      connect: () => {
        told.push('sim');
      },
    });
    const all = heard(() => {
      contacts.hearContacts((c) => {
        told.push(c.at);
      });
      void hand.plugIn('x');
      frames(hand, 90);
    });
    expect(all).toStrictEqual([]);
    expect(told.slice(0, 2)).toStrictEqual(['in', 'sim']);
  });
});

describe('the outline while a plug is held', () => {
  it.each([
    ['a header with no id', null, 'plug.port'],
    ['a socket of the wall plate', 'socket', 'plug.port'],
    ['the ATX socket', 'atx', 'atx'],
  ])('is on %s alone', (_name, target, outlined) => {
    const hand = handOn({ ...rigOf(60), target }, false);
    hand.grab('x', 100, 100);
    hand.frame(1 / 60, new PerspectiveCamera());
    expect(hand.targets()).toStrictEqual([outlined]);
    hand.cancel();
    hand.frame(1 / 60, new PerspectiveCamera());
    expect(hand.targets()).toStrictEqual([]);
  });
});

describe('a plug held at a socket farther than its own', () => {
  it('lets out cable, and lines up in front of it', () => {
    const rig: CableRig = {
      ...rigOf(60),
      alts: [{ port: 'far', at: [0, 3000, 300] }],
      seated: (ex) => ex.map((e): V3[] => [[e.at[0], 0, 0], [e.at[0], 0, 700], [e.at[0], e.at[1], 1000], e.at]),
    };
    const hand = handOn(rig, false),
      cam = new PerspectiveCamera(60, 1, 1, 50_000);
    cam.position.set(0, 3000, 9000);
    cam.updateMatrixWorld();
    hand.grab('x', 100, 100);
    hand.move(100, 100, null);
    for (let i = 0; i < 90; i++) {
      hand.frame(1 / 60, cam);
    }
    const { x, y, z } = must(hand.root.children[0], 'the plug').position;
    expect(dist([x, y, z], [0, 3000, 360])).toBeLessThan(5);
  });
});

/** Drags the plug by `px` over the canvas and lets go; `stays`: the machine runs on it. */
function dragged(px: number, stays = false) {
  const left: string[] = [],
    hand = handOn(rigOf(60), true, {
      disconnect: () => {
        left.push('out');
      },
    });
  hand[stays ? 'strain' : 'grab']('x', 100, 100);
  hand.move(100 + px, 100, null);
  const text = hand.label()?.text;
  frames(hand, 30);
  hand.release(100 + px, 100, false);
  frames(hand, 200);
  return { left, text, kind: hand.kind };
}

describe('one short drag of a seated plug', () => {
  it('takes it out, and a shorter one lets it go home', () => {
    expect(dragged(45).left).toStrictEqual(['out']);
    expect(dragged(30).left).toStrictEqual([]);
  });

  it('does not take out a plug that the machine runs on, however far the pull', () => {
    expect(dragged(300, true)).toMatchObject({ left: [], text: 'The machine runs on it', kind: null });
  });
});

describe('the zone of a socket', () => {
  it('is small for a plug that has just come out, and whole once the pointer has been away', () => {
    expect([snapsAt(20, true), snapsAt(40, true), snapsAt(40, false), snapsAt(71, false)]).toStrictEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});
