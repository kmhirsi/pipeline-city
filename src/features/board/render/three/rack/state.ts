// What a server shows of its state (docs/render/rack.md "The state"): the game gives one of these, and the model lights its lamps, turns its fans and draws its
// overlays from it. Pure data.
import { COUNTS } from './poses';

/** The overlay over an open server: none, or where the power goes, how hot each part is, how the air goes, what works, the way of the network's data. */
type ServerOverlay = 'none' | 'power' | 'heat' | 'air' | 'activity' | 'net';

/** What the game says a part takes (W). Without it the model works it out from the part's work (`drawOf`). */
interface Drawn {
  watts?: number;
  /** There is no part in its place. */
  empty?: boolean;
}
/** A part that failed stands still; one that is worn runs on, and dies soon. */
interface Wears {
  failed: boolean;
  worn?: boolean;
}
/** A part that works (0 to 1) at a temperature. */
interface Working extends Drawn {
  work: number;
  tempC: number;
}
export interface ServerState {
  /** Off: no mains. Standby: mains, the server is off, its controller runs. */
  power: 'off' | 'standby' | 'on';
  /** The light that finds the server among others. */
  find: boolean;
  /** Something needs a person: the health light blinks amber. */
  fault: boolean;
  /** West to east: how fast (0 to 1). */
  fans: readonly ({ speed: number } & Wears & Drawn)[];
  /** By bay. A bay that is empty has a caddy with no drive work. */
  drives: readonly ({ work: number } & Wears & Drawn)[];
  /** The lower one, the upper one. `live`: its cord brings mains. */
  supplies: readonly ({ live: boolean; watts: number; empty?: boolean } & Wears)[];
  cpus: readonly Working[];
  /** Each processor's four sticks as one. */
  memory: readonly Working[];
  /** By the riser's slot. */
  cards: readonly Working[];
  /** The air as it comes in and as it goes out. */
  inletC: number;
  outletC: number;
  overlay: ServerOverlay;
}

const many = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));
const ROOM_C = 24;

/** A server with no mains. */
export const offState = (): ServerState => ({
  power: 'off',
  find: false,
  fault: false,
  fans: many(COUNTS.fan, () => ({ speed: 0, failed: false })),
  drives: many(COUNTS.caddy, () => ({ work: 0, failed: false })),
  supplies: many(COUNTS.psu, () => ({ live: false, failed: false, watts: 0 })),
  cpus: many(COUNTS.cpu, () => ({ work: 0, tempC: ROOM_C })),
  memory: many(COUNTS.cpu, () => ({ work: 0, tempC: ROOM_C })),
  cards: many(COUNTS.card, () => ({ work: 0, tempC: ROOM_C })),
  inletC: ROOM_C,
  outletC: ROOM_C,
  overlay: 'none',
});

/** What the parts take (W): at rest, and more at full work. */
const WATTS = { cpu: [38, 165], memory: [12, 24], card: [14, 70], fan: [2, 14], drive: [2.4, 5] } as const;
const takes = ([rest, more]: readonly [number, number], work: number): number => rest + more * work;

/** The draw of each part of a server in a state (W). A part that failed takes none. */
export const drawOf = (s: ServerState): Record<'cpu' | 'memory' | 'card' | 'fan' | 'drive', number[]> => {
  const live = s.power === 'on';
  return {
    cpu: s.cpus.map((c) => (live ? (c.watts ?? takes(WATTS.cpu, c.work)) : 0)),
    memory: s.memory.map((c) => (live ? (c.watts ?? takes(WATTS.memory, c.work)) : 0)),
    card: s.cards.map((c) => (live ? (c.watts ?? takes(WATTS.card, c.work)) : 0)),
    fan: s.fans.map((f) => (live && !f.failed ? (f.watts ?? takes(WATTS.fan, f.speed)) : 0)),
    drive: s.drives.map((x) => (live && !x.failed ? (x.watts ?? takes(WATTS.drive, x.work)) : 0)),
  };
};
/** What the supplies lose as heat: they draw this much more than they give. */
const LOSS = 1.08;

/** A server at the load `work` (0 to 1): what the previews show, and a start for the game's own. */
export function runningState(work = 0.6): ServerState {
  const w = Math.max(0, Math.min(1, work));
  const s: ServerState = {
    ...offState(),
    power: 'on',
    fans: many(COUNTS.fan, () => ({ speed: 0.3 + 0.6 * w, failed: false })),
    drives: many(COUNTS.caddy, (k) => ({ work: w * (0.35 + ((k * 7) % 5) * 0.16), failed: false })),
    cpus: many(COUNTS.cpu, (k) => ({ work: w, tempC: 38 + 40 * w + 3 * k })),
    memory: many(COUNTS.cpu, () => ({ work: 0.8 * w, tempC: 36 + 20 * w })),
    cards: many(COUNTS.card, () => ({ work: 0.7 * w, tempC: 40 + 24 * w })),
    outletC: ROOM_C + 5 + 16 * w,
  };
  const watts = Object.values(drawOf(s))
    .flat()
    .reduce((n, x) => n + x, 0);
  return {
    ...s,
    supplies: many(COUNTS.psu, () => ({ live: true, failed: false, watts: (watts * LOSS) / COUNTS.psu })),
  };
}
