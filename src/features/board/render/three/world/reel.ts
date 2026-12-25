// The game's plug hand on the cables of a part that moves (`partsteps.ts`, `CableHand`): it pulls each plug out and takes the cable back into its
// hole before the part goes, and runs it out again after the part is in, with the steps a Build my PC job plays (`PlugHand.pullOut`, `stow`,
// `feed`). The sim has changed by then (the part is gone, its cables with it), so the hand reads the cables as the shown machine has them
// meanwhile, and tells the sim nothing.
import { connectCable, disconnectCable, snapshot } from '@/app/store';
import type { PlugHand } from '../plughand3d';
import type * as handTypes from '../plughandtypes';
import { takeBack } from '../plugreel';
import type * as partplayTypes from './partplay';
import { CABLE_QUICK, QUICK } from './partsteps';
import type * as partstepsTypes from './partsteps';
import type { Scope } from './world';

type HandHost = handTypes.HandHost;
type CableHand = partstepsTypes.CableHand;

/** The plugs a step pulled out (the shown machine still has them seated), the cables taken back, and how many steps play now. */
interface Reeling {
  pulled: Set<string>;
  held: Set<string>;
  runs: number;
}

const plugged = (id: string): boolean => snapshot.peek()?.cables.find((c) => c.id === id)?.connected === true;

/** The hand's host: the sim's cables, or the shown machine's own while a step plays. */
function hostOf(s: Scope, r: Reeling, toast: HandHost['toast']): HandHost {
  const machine = (): ReturnType<HandHost['machine']> => s.held.machine,
    shown = (): handTypes.HandSnap => ({
      cables: [...(machine()?.built ?? [])].map(([id, b]) => ({ id, connected: b.seated && !r.pulled.has(id) })),
    });
  return {
    machine,
    snapshot: () => (r.runs > 0 ? shown() : snapshot.peek()),
    toast,
    connect: (id, port) => {
      if (r.runs === 0) {
        connectCable(id, port);
      }
    },
    disconnect: (id) => {
      if (r.runs > 0) {
        r.pulled.add(id);
      } else {
        disconnectCable(id);
      }
    },
  };
}

/** A step of the hand plays: the hand reads the shown machine's cables meanwhile. */
async function run(r: Reeling, step: () => Promise<unknown>): Promise<void> {
  r.runs++;
  try {
    await step();
  } finally {
    r.runs--;
  }
}

/** Is the cable's plug still in its socket on the shown machine? */
const seated = (r: Reeling, m: partplayTypes.Host, id: string): boolean =>
  m.built?.get(id)?.seated === true && !r.pulled.has(id);

/** The hand's steps on the cables of the machine `m`. `moves`: whose pace they set (`Moves.pace`). */
const handOn = (
  { hand, moves }: { hand: PlugHand; moves: partplayTypes.Moves },
  r: Reeling,
  m: partplayTypes.Host,
): CableHand => ({
  has: (id) => (m.rig?.(id) ?? null) !== null,
  plugged: (id) => seated(r, m, id),
  pull: async (id, quick) =>
    run(r, async () => {
      moves.pace = quick ? QUICK : 1;
      try {
        await hand.pullOut(id, quick ? CABLE_QUICK : 1);
      } finally {
        moves.pace = 1;
      }
    }),
  out: async (id) =>
    run(r, async () => {
      if (await takeBack(hand, { id, plugged: seated(r, m, id) })) {
        r.held.add(id);
      }
    }),
  in: async (id) => run(r, async () => hand.feed(id, plugged(id))),
  stop: () => {
    hand.cancel();
  },
  hold: (ids) => {
    m.letRun?.(r.held);
    r.held.clear();
    r.pulled.clear();
    m.holdBack?.(ids);
    for (const id of ids) {
      r.held.add(id);
    }
  },
  free: (ids) => {
    m.letRun?.(ids);
    for (const id of ids) {
      r.held.delete(id);
      r.pulled.delete(id);
    }
  },
});

/** The hand's host in the game, and the hand's steps on a machine's cables once the hand is made (`bind`). */
export function reelHost(
  s: Scope,
  toast: HandHost['toast'],
): { host: HandHost; bind: (hand: PlugHand) => partplayTypes.Reel } {
  const r: Reeling = { pulled: new Set(), held: new Set(), runs: 0 };
  return { host: hostOf(s, r, toast), bind: (hand) => (m) => handOn({ hand, moves: s.held.moves }, r, m) };
}
