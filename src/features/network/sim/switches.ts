// The switches of the room and the way from the router to each (docs/SERVER_RACK.md "The network of the rack"): the one of a rack, and the small one on a shelf.
// Plain facts, worked out again when asked. `cabling.ts` plugs the machines in.

import type { Business } from '@/worker/game/business';
import { shelfName } from '@/worker/game/site/places';
import type * as places from '@/worker/game/site/places';
import { rackName } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import { smallId } from '@/worker/game/site/smallSwitch';
import { Free } from './jacks';
import { apart } from './near';
import { RACK_SWITCH, SMALL_SWITCH } from './rackswitch';
import type * as rackswitchTypes from './rackswitch';

export { Free } from './jacks';

/** A switch that serves.In a rack it is the first one: another one there is a spare, with no cable in it. */
export interface NetSwitch {
  /** Its gear id; a small one has a number below 0 (`smallSwitch.ts`). */
  id: number;
  /** Its rack, or the shelf whose post has it. */
  rack: racksTypes.RackId | null;
  shelf: places.ShelfId | null;
  /** It has power. */
  on: boolean;
  /** Where its uplink goes: another switch and its port, or the router (null). */
  above: { sw: NetSwitch; port: number } | null;
  /** The cables of its uplink that found a jack (two are joined to one), and the speed of all of them, Mbit/s each way. */
  links: number;
  mbps: number;
  /** The uplink runs in the 10 Gbit/s cages, not in a copper port. */
  fast: boolean;
}

export const specOf = ({ shelf }: Pick<NetSwitch, 'shelf'>): rackswitchTypes.SwitchSpec =>
  shelf === null ? RACK_SWITCH : SMALL_SWITCH;

/** "switch in the half rack", "small switch on the shelf in bay A". */
export const switchText = ({ rack, shelf }: Pick<NetSwitch, 'rack' | 'shelf'>): string =>
  shelf === null ? `switch in the ${rackName(rack ?? 'half')}` : `small switch on the ${shelfName(shelf)}`;

/** The switches from the router to this one, this one last. */
export const wayTo = (sw: NetSwitch): NetSwitch[] => (sw.above ? [...wayTo(sw.above.sw), sw] : [sw]);

/** What the uplink of a switch can carry through all that is above it. */
export const wayMbps = (sw: NetSwitch): number => Math.min(...wayTo(sw).map((s) => s.mbps));

/** The numbers of the ports that an uplink takes: the first copper ports, or the last cages. The copper ports count first (`rackswitch.ts`). */
export const uplinkPorts = (sw: Pick<NetSwitch, 'links' | 'fast' | 'shelf'>): number[] => {
  const { copper, cages } = specOf(sw);
  return Array.from({ length: sw.links }, (_, k) => (sw.fast ? copper.ports + cages.ports - 1 - k : k));
};

/** The router's jacks. */
export interface Jacks {
  mbps: number;
  free: Free;
}

/** A switch with what is still free on it. */
export class Panel {
  /** The player bought a second uplink cable for it. */
  private readonly two: boolean;
  private readonly copper: Free;
  private readonly cages: Free;
  private next = 0;

  constructor(
    readonly sw: NetSwitch,
    readonly place: places.PlaceId | null,
    two = false,
  ) {
    const { copper, cages } = specOf(sw);
    this.two = two;
    this.copper = new Free(copper.ports);
    this.cages = new Free(cages.ports);
  }

  /** A port of its own for one more cable of the uplink. */
  private join(mbps: number): void {
    const { sw } = this,
      { copper, cages } = specOf(sw);
    if (sw.fast) {
      this.cages.take();
    } else {
      this.copper.take();
      this.next++;
    }
    sw.links++;
    sw.mbps += Math.min(mbps, sw.fast ? cages.mbps : copper.mbps);
  }

  /** The first cable of its uplink goes to the router, if a jack is free. */
  toRouter({ mbps, free }: Jacks): void {
    if (this.sw.links === 0 && free.take()) {
      this.join(mbps);
    }
  }

  /** The second one too: only beside a first one that is there. */
  again({ mbps, free }: Jacks): void {
    if (this.two && this.sw.links === 1 && free.take()) {
      this.join(mbps);
    }
  }

  /** With no jack of the router it hangs on another switch. */
  on(above: Panel): void {
    const { sw } = this,
      jack = above.jack(sw.fast ? specOf(above.sw).cages.mbps : 0);
    if (jack) {
      sw.above = { sw: above.sw, port: jack.port };
      this.join(jack.mbps);
    }
  }

  /** The port that a cable gets, or null: a cage for a card that is faster than copper (`card`, Mbit/s), while there is one. */
  jack(card: number): { port: number; mbps: number } | null {
    const { copper, cages } = specOf(this.sw);
    if (card > copper.mbps && this.cages.take()) {
      return { port: copper.ports + this.cages.rest, mbps: cages.mbps };
    }
    return this.copper.take() ? { port: this.next++, mbps: copper.mbps } : null;
  }

  /** It is on the network and has a port. */
  get open(): boolean {
    return this.sw.links > 0 && this.copper.rest > 0;
  }
}

/** The nearest one that has a port for a cable from here. */
export const nearest = (panels: readonly Panel[], from: places.PlaceId | null): Panel | undefined =>
  panels.filter((p) => p.open).toSorted((a, b) => apart(a.place, from) - apart(b.place, from))[0];

/** The switches that serve: those of the racks, in the order of the racks, then the small ones. None has its uplink yet. */
export function panelsOf({ site: { racks, small, power } }: Business): Panel[] {
  const none = { on: false, above: null, links: 0, mbps: 0 };
  const inRacks = racks.list.flatMap(({ id: rack, place, gear: list }) => {
    const gear = list.toSorted((a, b) => b.unit - a.unit).find((g) => g.kind === 'switch');
    if (!gear || place === null) {
      return [];
    }
    // (it has one cord, in strip A: dark, it carries nothing)
    const on = power.gives(rack, power.stripA(rack));
    return [
      new Panel({ ...none, id: gear.id, rack, shelf: null, on, fast: gear.fast === true }, place, gear.links === 2),
    ];
  });
  const onShelves = [...small.at].map((shelf) => {
    const on = power.gives('desk', 'room');
    return new Panel({ ...none, id: smallId(shelf), rack: null, shelf, on, fast: false }, `${shelf}-low`);
  });
  return [...inRacks, ...onShelves];
}
