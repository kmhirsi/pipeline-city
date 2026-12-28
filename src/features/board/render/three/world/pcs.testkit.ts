/* oxlint-disable import/max-dependencies -- a world of two machines */
// What the tests of the two PCs in the room share (`pcswap.test.ts`, `beside.test.ts`): a world of two machines that build nothing.
import { assert, vi } from 'vitest';
import { Box3, Color, Group, Mesh, PointLight, Scene, Vector3 } from 'three';
import { putAt } from '@/core/render/three/standview';
import { snap } from '@/core/ui/testdata';
import { roomGeo } from '@/features/room/render/shell/room';
import { machineKey } from '../machine3d';
import { atDetail } from './build';
import { newHeld } from './held';
import type * as heldTypes from './held';
import { ON_DESK } from '../machine/spot';
import { spotAt } from './places';
import { atTiers } from './tiers';
import type { Snapshot } from './types';
import type * as worldTypes from './world';

type Core = worldTypes.Core;
type Held = heldTypes.Held;
type Machine = NonNullable<Held['machine']>;

const isCore = (x: unknown): x is Core => typeof x === 'object' && x !== null && 'held' in x && 'stage' in x;
const isMachine = (x: unknown): x is Machine => typeof x === 'object' && x !== null && 'root' in x;

/** The calls of a machine that the tests count. */
const calls = () => ({
  patch: vi.fn<() => boolean>(() => true),
  closeDoor: vi.fn<() => void>(),
  frame: vi.fn<(s: unknown, p: unknown) => void>(),
  dispose: vi.fn<() => void>(),
  syncCables: vi.fn<(s: Snapshot, geo: unknown) => void>(),
});

/** A machine as the change of focus reads it. */
function machine(own: ReturnType<typeof calls>, spot = ON_DESK): Machine {
  const root = new Group(),
    m: unknown = {
      root,
      spot,
      rgb: new PointLight(),
      spill: new PointLight(),
      caseBox: new Box3(new Vector3(0, 0, 0), new Vector3(1000, 1000, 500)),
      caseRoots: [new Mesh()],
      lampGain: 1,
      accent: new Color(0x8b_5c_ff),
      caseRgb: true,
      button: { on: 1 },
      rest: new Map(),
      art: { dressed: true },
      fans: [],
      quiet: false,
      setLights: vi.fn<() => void>(),
      setOpen: vi.fn<() => void>(),
      holdDetail: vi.fn<() => void>(),
      ...own,
    };
  putAt(root, spot.at);
  assert(isMachine(m));
  return m;
}

const isRoom = (x: unknown): x is NonNullable<Held['room']> => typeof x === 'object' && x !== null && 'geo' in x;

/** A room with nothing in it. */
export function emptyRoom(): NonNullable<Held['room']> {
  const room: unknown = { root: new Group(), geo: roomGeo() };
  assert(isRoom(room));
  return room;
}

/** A PC's dies. */
const chips = () => ({ live: {}, rest: vi.fn<() => void>(), dispose: vi.fn<() => void>() });

/** The world, its two machines with their calls, their snapshots and their dies. */
interface TwoPcs {
  c: Core;
  /** PC 2 as the world holds it. */
  still: Held['others'][number];
  one: Machine;
  two: Machine;
  s: Snapshot;
  s2: Snapshot;
  dies: Record<'one' | 'two', ReturnType<typeof chips>>;
  calls: Record<'one' | 'two', ReturnType<typeof calls>>;
}

/** The world with PC 1 (a board and a case of tier 2) in focus, and PC 2 (of tier 1) on the bench. */
export function twoPcs(): TwoPcs {
  const did = { one: calls(), two: calls() },
    one = machine(did.one),
    two = machine(
      did.two,
      atTiers(atDetail({ tier: 1, caseTier: 1 }), () => spotAt('bench', null)),
    ),
    s = snap({ boardTier: 2, caseTier: 2 }),
    s2 = snap({ boardTier: 1, caseTier: 1 }),
    scene = new Scene(),
    at = atDetail({ tier: 2, caseTier: 2 }),
    dies = { one: chips(), two: chips() },
    still = { id: 2, m: two, s: s2, key: machineKey(s2), at: atDetail({ tier: 1, caseTier: 1 }), chips: dies.two },
    held = Object.assign(newHeld(), {
      machine: one,
      machKey: machineKey(s),
      snap: s,
      at,
      desk: at,
      warmed: true,
      inGame: true,
      lamps: one,
      others: [still],
    });
  one.root.add(one.rgb, one.spill);
  scene.add(one.root, two.root);
  const c: unknown = {
    held,
    live: { chips: dies.one, fx: { clear: vi.fn<() => void>() } },
    stage: { scene, demand: { ask: vi.fn<() => void>() }, shadows: { reset: vi.fn<() => void>() } },
  };
  assert(isCore(c));
  const [pc] = held.others;
  assert(pc !== undefined);
  return { c, still: pc, one, two, s, s2, dies, calls: did };
}
