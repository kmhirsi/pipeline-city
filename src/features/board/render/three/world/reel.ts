// The game's plug hand on the cables of a part that moves (`partsteps.ts`, `CableHand`): it pulls each plug out and takes the cable back into its
// hole before the part goes, and runs it out again after the part is in, with the steps a Build my PC job plays (`PlugHand.pullOut`, `stow`,
// `feed`). The sim has changed by then (the part is gone, its cables with it), so the hand reads the cables as the shown machine has them
// meanwhile, and tells the sim nothing.
import { connectCable, disconnectCable, snapshot } from '@/app/store';
import type * as handTypes from '../plughandtypes';
import { takeBack } from '../plugreel';
import type { HandPool } from './handpool';
import type * as partplayTypes from './partplay';
import { chainPace } from './partsteps';
import type * as partstepsTypes from './partsteps';
import type { Scope } from './world';

type HandHost = handTypes.HandHost;
type CableHand = partstepsTypes.CableHand;

/** The plugs a step pulled out (the shown machine still has them seated), the cables taken back, and how many steps play now. */
interface Reeling {
  pulled: Set<string>;
  held: Set<string>;
  runs: number;
  /** How many of them are of a chain (quicker than one alone). */
  quicks: number;
}

type Hand = Parameters<Parameters<HandPool['use']>[0]>[0];

/** What the steps work with: the hands, whose pace they set (`Moves.pace`), and what they did. */
interface Work {
  pool: HandPool;
  moves: partplayTypes.Moves;
  r: Reeling;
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

/** A step of a hand plays: the hands read the shown machine's cables meanwhile, and go `pace` times quicker while cables of a chain move. */
async function run({ r, pool, moves }: Work, pace: number, step: (hand: Hand) => Promise<unknown>): Promise<void> {
  const quick = pace > 1;
  r.runs++;
  if (quick) {
    r.quicks++;
    moves.pace = Math.max(moves.pace, pace);
  }
  try {
    await pool.use(step);
  } finally {
    r.runs--;
    if (quick) {
      r.quicks--;
      moves.pace = r.quicks > 0 ? moves.pace : 1;
    }
  }
}

/** Is the cable's plug still in its socket on the shown machine? */
const seated = (r: Reeling, m: partplayTypes.Host, id: string): boolean =>
  m.built?.get(id)?.seated === true && !r.pulled.has(id);

/** The hands' steps on the cables of the machine `m`. */
function handOn(work: Work, m: partplayTypes.Host): CableHand {
  const { r, pool } = work;
  return {
    has: (id) => (m.rig?.(id) ?? null) !== null,
    plugged: (id) => seated(r, m, id),
    pull: async (id) => run(work, chainPace(2), async (hand) => hand.pullOut(id)),
    out: async (id, pace) =>
      run(work, pace, async (hand) => {
        if (await takeBack(hand, { id, plugged: seated(r, m, id) })) {
          r.held.add(id);
        }
      }),
    in: async (id, pace) => run(work, pace, async (hand) => hand.feed(id, plugged(id))),
    stop: () => {
      pool.cancel();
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
  };
}

/** The hands' host in the game, and their steps on a machine's cables once they are there (`bind`). */
export function reelHost(
  s: Scope,
  toast: HandHost['toast'],
): { host: HandHost; bind: (pool: HandPool) => partplayTypes.Reel } {
  const r: Reeling = { pulled: new Set(), held: new Set(), runs: 0, quicks: 0 };
  return { host: hostOf(s, r, toast), bind: (pool) => (m) => handOn({ pool, moves: s.held.moves, r }, m) };
}
