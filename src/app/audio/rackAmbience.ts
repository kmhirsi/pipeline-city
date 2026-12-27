// The hum of the racks and of the air conditioner: the servers' fans by their number, their speed and how far the eye is, the cooler by the heat it moves. Pure TS:
// the director owns one, the engine is its sink (`AmbienceSink`), and the numbers come from MIX. A game without a rack asks for nothing.
import type { MachineSummary, Snapshot } from '../../worker/protocol';
import type { AmbienceSink } from './ambience';
import { createBatteryBeep } from './batteryBeep';
import type { Ears } from './ears';
import { MIX } from './mixTokens';

const HUM = 'amb_rack_hum_loop',
  AIR = 'amb_aircon_loop';
type Rack = 'half' | 'full';
const RACKS: readonly Rack[] = ['half', 'full'];

/** The servers of a rack that run, and the mean speed of their fans (0 to 1). */
interface Running {
  on: number;
  fan: number;
}
/** What hums in the room now. */
export interface RackLoad extends Record<Rack, Running> {
  /** The heat the air conditioner moves, over the most it can (0 to 1); null: there is none, or it has no power. */
  cooling: number | null;
  /** The machine in view is a server: its fans are the rack's, and the PC's hum is silent. */
  server: boolean;
}

/** What hums, by the machines of the business. A server whose controller cannot be reached turns its fans at `restFan`. */
export function rackLoad(
  s: Partial<Pick<Snapshot, 'site' | 'rackNet'>>,
  machines: readonly Pick<MachineSummary, 'id' | 'powered' | 'rack'>[],
  inView: number,
): RackLoad {
  const speeds = new Map(s.rackNet?.controllers.map((c) => [c.machine, c.sensors?.fans.speed])),
    running = (id: Rack): Running => {
      let on = 0,
        sum = 0;
      for (const m of machines) {
        if (m.powered && m.rack?.id === id) {
          on++;
          sum += speeds.get(m.id) ?? MIX.ambience[HUM].servers.restFan;
        }
      }
      return { on, fan: on > 0 ? sum / on : 0 };
    },
    airCon = s.site?.climate.airCon ?? null;
  return {
    half: running('half'),
    full: running('full'),
    cooling: airCon && airCon.drawW > 0 ? Math.min(1, Math.max(0, airCon.coolingW / airCon.maxW)) : null,
    server: machines.some((m) => m.id === inView && m.rack !== undefined),
  };
}

const between = (a: number, b: number, x: number): number => a + (b - a) * x;
const power = (dB: number): number => 10 ** (dB / 10);
/** A step nobody hears (dB, and of the rate): the engine is not asked for less. */
const tenth = (x: number): number => Math.round(x * 10) / 10,
  fine = (x: number): number => Math.round(x * 200) / 200;

/** What the distance takes from a level (dB): the first metres all, the far end of the room no more. */
const farDb = (t: { nearM: number; farDb: number; farthestDb: number }, m: number | null): number =>
  Math.max(t.farthestDb, t.farDb * Math.log2(Math.max(1, (m ?? 0) / t.nearM)));

/** The level (dB) and rate of all servers that run, heard from here; null: none runs. */
export function serversAt(load: Pick<RackLoad, Rack>, ears: Ears): { gainDb: number; rate: number } | null {
  const t = MIX.ambience[HUM].servers;
  let on = 0,
    fans = 0,
    sum = 0;
  for (const id of RACKS) {
    const { on: servers, fan } = load[id];
    if (servers > 0) {
      on += servers;
      fans += servers * fan;
      sum += power(between(t.gainDbAt0, t.gainDbAt1, fan) + t.doublingDb * Math.log2(servers) + farDb(t, ears[id]));
    }
  }
  return on === 0
    ? null
    : {
        gainDb: tenth(Math.min(t.maxDb, 10 * Math.log10(sum))),
        rate: fine(between(t.rateAt0, t.rateAt1, fans / on)),
      };
}

/** The level (dB) and rate of the air conditioner that moves the share `x` of its heat, `m` metres away. */
export function coolerAt(x: number, m: number | null): { gainDb: number; rate: number } {
  const t = MIX.ambience[AIR].cooling;
  return {
    gainDb: tenth(between(t.gainDbAt0, t.gainDbAt1, x) + farDb(t, m)),
    rate: fine(between(t.rateAt0, t.rateAt1, x)),
  };
}

type Loop = typeof HUM | typeof AIR;
type Tone = { gainDb: number; rate: number } | null;

/** A loop that plays while it has a tone, and follows it. */
function follower(sink: AmbienceSink, id: Loop, smoothMs: number): (tone: Tone) => void {
  let last: Tone = null;
  return (tone) => {
    const set = tone !== null && (last?.gainDb !== tone.gainDb || last.rate !== tone.rate);
    if (set) {
      sink.setLoop(id, tone, smoothMs);
    }
    if ((tone === null) !== (last === null)) {
      if (tone) {
        sink.startLoop(id, MIX.ambience[id].fadeInMs);
      } else {
        sink.stopLoop(id, MIX.ambience[id].fadeOutMs);
      }
    }
    last = tone;
  };
}

export interface RackAmbience {
  /** What hums now; null: no game. */
  onLoad: (load: RackLoad | null) => void;
  onEars: (ears: Ears) => void;
  /** The clock's speed (0: it stands): the loops dip while it stands, as the PC's hum does. */
  onSpeed: (speed: number) => void;
  /** A studio shows: the room is not heard there. */
  onStudio: (shows: boolean) => void;
  /** Is it time for a battery supply to beep (`batteryBeep.ts`)? */
  beepDue: ReturnType<typeof createBatteryBeep>;
}

export function createRackAmbience(sink: AmbienceSink): RackAmbience {
  const servers = follower(sink, HUM, MIX.ambience[HUM].servers.smoothMs),
    cooler = follower(sink, AIR, MIX.ambience[AIR].cooling.smoothMs);
  let load: RackLoad | null = null,
    ears: Ears = { half: null, full: null, cooler: null },
    studio = false,
    stands = false;
  const sync = (): void => {
    const heard = studio ? null : load;
    servers(heard && serversAt(heard, ears));
    cooler(heard && heard.cooling !== null ? coolerAt(heard.cooling, ears.cooler) : null);
  };
  return {
    beepDue: createBatteryBeep(),
    onLoad(next) {
      load = next;
      sync();
    },
    onEars(next) {
      ears = next;
      sync();
    },
    onStudio(shows) {
      studio = shows;
      sync();
    },
    onSpeed(speed) {
      if ((speed === 0) !== stands) {
        stands = speed === 0;
        for (const id of [HUM, AIR] as const) {
          sink.dipLoop(id, stands ? MIX.pause.ambienceGainDb[id] : 0, MIX.pause.fadeMs);
        }
      }
    },
  };
}
