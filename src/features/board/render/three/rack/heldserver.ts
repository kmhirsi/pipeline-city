// One server in the hands (docs/render/rack.md "The hands"): it follows what the game has in it, and puts each part on the model while nobody sees it.
import type { MachineSummary } from '@/worker/protocol';
import type * as specsTypes from '@/features/board/sim/specs';
import { boardOf, cardOf, cpuOf, fitOf, lookOf } from './fits';
import { ServerGrips } from './grips';
import { OPENERS, ROWS } from './handparts';
import type * as handpartsTypes from './handparts';
import { ServerHands } from './hands';
import { TIERED } from './partwear';
import type * as partwearTypes from './partwear';
import { STEPS, isStill } from './poses';
import type { Rack } from './rack';
import type { Server } from './server';

const isTiered = (row: handpartsTypes.Row): row is partwearTypes.Tiered => (TIERED as readonly string[]).includes(row);

type Told = Pick<MachineSummary, 'rack' | 'powered'>;
/** What a server tells of itself, as one text. */
const keyOf = ({ rack }: Told): string => `${rack?.parts ?? ''}|${rack?.loose?.join(' ') ?? ''}`;
const pluggedOf = ({ rack }: Told): boolean[] => [0, 1].map((i) => rack?.loose?.includes(`psu-bay${i}`) !== true);

export class HeldServer {
  readonly hands: ServerHands;
  /** It runs. */
  on: boolean;
  /** A part has started its way in. */
  came = false;
  /** Made when it is first in view. */
  private made: ServerGrips | null = null;
  private key: string;
  private readonly cpus: (specsTypes.CpuSpec | null)[] = [null, null];
  /** The cards whose models still wait: the server's inside was on its way when they came. */
  private readonly owed = new Set<number>();
  /** All of it is at rest: it waits for the game or the player. */
  private quiet = false;

  constructor(
    readonly server: Server,
    private readonly rack: Rack,
    m: Told,
  ) {
    this.hands = new ServerHands(fitOf(m.rack?.parts ?? ''), server.plan, pluggedOf(m));
    this.key = keyOf(m);
    this.on = m.powered;
    server.wearBoard(boardOf(m.rack?.parts ?? ''));
    this.dress();
  }

  get grips(): ServerGrips {
    this.made ??= new ServerGrips(this.server.plan);
    return this.made;
  }

  /** The hand comes to this server, or leaves it: then it shuts. */
  hold(on: boolean): void {
    const { grips, hands, server } = this;
    this.quiet = false;
    server.gripped = on;
    if (on) {
      server.root.add(grips.root);
    } else {
      hands.ready(null);
      hands.shutAll();
      grips.show(null);
    }
  }

  /** The game's word on it; one that nobody sees is at once as the game has it. */
  tell(m: Told, seen: boolean): void {
    const { hands, server } = this,
      key = keyOf(m);
    if (this.key !== key) {
      this.key = key;
      this.quiet = false;
      server.wearBoard(boardOf(m.rack?.parts ?? ''));
      hands.set(fitOf(m.rack?.parts ?? ''), pluggedOf(m));
      if (!seen) {
        hands.settle();
        this.dress();
      }
    }
    if (m.powered && !this.on) {
      hands.shutAll(OPENERS.filter((o) => !STEPS[o].live));
    }
    this.on = m.powered;
  }

  /** `dt` seconds go by. Returns whether something moved. */
  move(dt: number, place: Omit<handpartsTypes.Place, 'wear'>): boolean {
    const { hands, owed, server } = this;
    if (this.quiet && !server.gripped) {
      return false;
    }
    for (const i of owed) {
      if (!this.wear('card', i, hands.shown.card[i] ?? null)) {
        return true;
      }
      owed.delete(i);
    }
    const wear: handpartsTypes.Place['wear'] = (row, i, what) => {
        const done = this.wear(row, i, what);
        this.came ||= done && what !== null;
        return done;
      },
      moved = hands.step(dt, { ...place, wear });
    if (moved) {
      this.place();
    }
    this.quiet = !moved && !hands.busy && !hands.rear && isStill(hands.pose);
    return moved;
  }

  /** The model stands as the hands have it. */
  private place(): void {
    const { hands, rack, server } = this;
    server.cords = hands.cords;
    rack.pose(rack.servers.indexOf(server), hands.pose);
  }

  /** All of its places as the hands have them, at once. */
  private dress(): void {
    const { hands } = this;
    for (const row of ROWS) {
      for (const [i, what] of hands.shown[row].entries()) {
        if (!this.wear(row, i, what)) {
          this.owed.add(i);
        }
      }
    }
    this.place();
  }

  /** Another part in one place, while nobody sees it. False: its model is not built yet. */
  private wear(row: handpartsTypes.Row, i: number, what: string | null): boolean {
    const { cpus, server } = this;
    // (an empty place keeps the look of what was in it: nothing shows there)
    if (isTiered(row) && what !== null) {
      server.wearPart(row, i, lookOf(what));
    }
    if (row === 'cpu') {
      cpus[i] = cpuOf(what);
      server.dress(cpus);
    } else if (row === 'caddy') {
      server.wearDrive(i, what !== null);
    }
    return row !== 'card' || server.wearCard(i, cardOf(what));
  }
}
