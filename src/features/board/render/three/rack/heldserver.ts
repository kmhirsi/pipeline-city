// One server in the hands (docs/render/rack.md "The hands"): it follows what the game has in it, and puts each part on the model while nobody sees it.
import type { MachineSummary } from '@/worker/protocol';
import type * as specsTypes from '@/features/board/sim/specs';
import { boardOf, cardOf, cpuOf, fitOf, lookOf } from './fits';
import { ServerGrips } from './grips';
import { OPENERS, ROWS } from './handparts';
import type * as handpartsTypes from './handparts';
import { ServerHands } from './hands';
import { STEPS, isStill } from './poses';
import type { Rack } from './rack';
import type { Server } from './server';
import { takeLeads } from './touches';

type Told = Pick<MachineSummary, 'rack' | 'powered'>;
/** What a server tells of itself, as one text. */
const keyOf = ({ rack }: Told): string => `${rack?.parts ?? ''}|${rack?.loose?.join(' ') ?? ''}`;
/** Which of its cords are in (`LEADS`). */
const pluggedOf = ({ rack }: Told): boolean[] =>
  ['psu-bay0', 'psu-bay1', 'lan'].map((slot) => rack?.loose?.includes(slot) !== true);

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
  /** The parts whose models still wait: the server's inside was on its way when they came. */
  private owed: { row: handpartsTypes.Row; i: number }[] = [];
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
      server.wearBoard(boardOf(key));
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
    const { hands, server } = this;
    if (this.quiet && !server.gripped) {
      return false;
    }
    this.owed = this.owed.filter(({ row, i }) => !this.wear(row, i, hands.shown[row][i] ?? null));
    if (this.owed.length > 0) {
      return true;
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
    takeLeads(server.cords, hands.cords);
    server.cords = [...hands.cords];
    rack.pose(rack.servers.indexOf(server), hands.pose);
  }

  /** All of its places as the hands have them, at once. */
  private dress(): void {
    const { hands, server } = this;
    server.wearBoard(boardOf(this.key));
    this.owed = ROWS.flatMap((row) =>
      hands.shown[row].flatMap((what, i) => (this.wear(row, i, what) ? [] : [{ row, i }])),
    );
    this.place();
  }

  /** Another part in one place, while nobody sees it. False: its model is not built yet. */
  private wear(row: handpartsTypes.Row, i: number, what: string | null): boolean {
    const { cpus, server } = this;
    if (row === 'cpu') {
      cpus[i] = cpuOf(what);
      server.wear(cpus, true);
      return true;
    }
    if (row === 'card') {
      return server.wearCard(i, cardOf(what));
    }
    return server.wearPart(row === 'caddy' ? 'drive' : row, i, lookOf(what));
  }
}
