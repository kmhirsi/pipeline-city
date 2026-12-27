// The hands on a server (docs/render/rack.md "The hands"): from what the game says is in it (`Fit`) and what the player opened, one movement after the other, in the
// order of `poses.ts`. What is in the way opens first, a part goes out and the new one comes in, and what the player shuts goes back in the reverse order. A
// movement that is called back turns round where it is. Pure: numbers only, `world/rackhands.ts` moves the models.
import { DOORS, KEEPS, LEADS, OPENERS, PARTS, SECONDS, isOpener, isRow, restOf } from './handparts';
import type * as handpartsTypes from './handparts';
import { HandState } from './handstate';
import type * as planTypes from './plan';
import { inTheWay, stepsBefore } from './poses';
import type * as posesTypes from './poses';

type Step = posesTypes.Step;
type Opener = handpartsTypes.Opener;
type Row = handpartsTypes.Row;
type Fit = handpartsTypes.Fit;
type Piece = handpartsTypes.Piece;
type Place = handpartsTypes.Place;
/** A movement gathers way, or turns round, in this time (s). */
const GATHER = 0.14;
/** Faster than its own pace: a thing that only makes way; an empty carrier; with each further part that waits, up to the last. */
const MAKES_WAY = 1.3,
  EMPTY = 2.4,
  EACH = 0.2,
  MOST = 2.2;
/** The cable arm stays aside this long after the last work behind it (s). */
const LINGER = 1.2,
  /** A power cord comes out of its inlet, or goes in (s). */
  CORD_S = 0.55;

export class ServerHands extends HandState {
  /** The power cords and the network cable (`LEADS`): 0 in, 1 off. A supply moves with its cord off only. */
  readonly cords: [number, number, number] = [0, 0, 0];
  private plugged: readonly boolean[] = [];
  /** What stays open until the player shuts it. */
  private readonly opened = new Set<Opener>();
  /** What a part in the hand asks for: the server is ready for it when it is let go. */
  private want: Row | null = null;
  private cur: Piece | null = null;
  private speed = 0;
  private idle = LINGER;

  constructor(
    fit: Fit,
    private readonly chassis: Pick<planTypes.Chassis, 'd'>,
    plugged: readonly boolean[] = [],
  ) {
    super(fit);
    this.plugged = plugged;
    this.settle();
  }

  /** Everything at rest at once, as the game has it: a server that nobody sees. */
  settle(): void {
    this.rest();
    this.opened.clear();
    this.cur = null;
    this.speed = 0;
    for (const k of LEADS) {
      this.cords[k] = this.cordGoal(k);
    }
  }

  /** The game has these parts in it now, and these of its leads in (`LEADS`). */
  set(fit: Fit, plugged = this.plugged): void {
    this.fit = fit;
    this.plugged = plugged;
  }

  /** Where a lead goes to: off while the game has it out; the cord of a supply also while the supply moves or is not there. */
  private cordGoal(k: (typeof LEADS)[number]): 0 | 1 {
    const bare = k < 2 && (this.isBusy({ step: 'psu', k }) || this.shown.psu[k] === null);
    return bare || this.plugged[k] === false ? 1 : 0;
  }

  /** The cords go by themselves, beside what else moves. */
  private plug(dt: number, place: Place): boolean {
    let moved = false;
    for (const k of LEADS) {
      const to = this.cordGoal(k),
        was = this.cords[k];
      if (was !== to && place.rear) {
        this.cords[k] = to > was ? Math.min(1, was + dt / CORD_S) : Math.max(0, was - dt / CORD_S);
        moved = true;
      }
    }
    return moved;
  }

  /** A part of this kind is in the player's hand (null: none is): its places come free. */
  ready(row: Row | null): void {
    this.want = row;
  }

  /** Does the player want this open, or a part that moves need it? */
  isOpen(step: Opener): boolean {
    return this.opened.has(step) || this.needed().has(step);
  }

  /** The player opens this, and what is in its way. */
  open(step: Opener): void {
    for (const s of [...stepsBefore(step, this.chassis), step]) {
      if (isOpener(s)) {
        this.opened.add(s);
      }
    }
  }

  /** The player shuts this, and what stands on it. */
  shut(step: Opener): void {
    for (const s of OPENERS) {
      if (s === step || stepsBefore(s, this.chassis).includes(step)) {
        this.opened.delete(s);
      }
    }
  }

  /** The last thing that was opened goes back. False: all is shut. */
  back(): boolean {
    const last = [...OPENERS].toReversed().find((s) => this.opened.has(s));
    if (last) {
      this.shut(last);
    }
    return last !== undefined;
  }

  /** All that the player opened goes back; with `only`, these. */
  shutAll(only: readonly Opener[] = OPENERS): void {
    for (const s of only) {
      this.shut(s);
    }
  }

  /** Is anything open, or on its way? */
  get busy(): boolean {
    return this.cur !== null || this.opened.size > 0 || this.next() !== null;
  }

  /** Does something move now? */
  get moving(): boolean {
    return this.cur !== null;
  }

  /** The kind of part that is changed now, or goes back to its place; null: none. */
  get row(): Row | null {
    const step = PARTS.find((p) => isRow(p.step) && this.swaps(p.step, p.k))?.step ?? this.cur?.step;
    return step !== undefined && isRow(step) ? step : null;
  }

  /** Is there work at its rear: a supply on its way, or the arm aside? */
  get rear(): boolean {
    const cords = LEADS.some((k) => this.cords[k] !== this.cordGoal(k));
    return this.want === 'psu' || cords || this.pose.arm > 0 || this.opened.has('arm') || this.rowBusy('psu');
  }

  /** What the parts that move need open. */
  private needed(): Set<Step> {
    const out = new Set<Step>();
    for (const p of [
      ...PARTS.filter((x) => this.isBusy(x)),
      ...(this.want === null ? [] : [{ step: this.want, k: 0 }]),
    ]) {
      for (const s of stepsBefore(p.step, this.chassis)) {
        out.add(s);
      }
    }
    return out;
  }

  /** The half rack rolls out only with its servers in: work at the rear waits for that, and the server opens again after it. */
  private rearFirst(): boolean {
    return (
      this.chassis.d < 500 && this.rear && !PARTS.some((p) => p.step !== 'psu' && p.step !== 'caddy' && this.isBusy(p))
    );
  }

  /** Where a thing goes to now. */
  private goal(p: Piece): 0 | 1 {
    const { step, k } = p;
    if (step === 'plate') {
      return this.isBusy({ step: 'cpu', k }) ? 1 : 0;
    }
    if (isOpener(step)) {
      if (step === 'arm') {
        return this.opened.has(step) || this.needed().has(step) || (this.pose.arm > 0 && this.idle < LINGER) ? 1 : 0;
      }
      return !this.rearFirst() && (this.opened.has(step) || this.needed().has(step)) ? 1 : 0;
    }
    if (this.swaps(step, k)) {
      return 1;
    }
    // (a heatsink also makes way for the processor under it)
    const under = step === 'heatsink' && (this.at({ step: 'plate', k }) > 0 || this.isBusy({ step: 'cpu', k }));
    return under ? 1 : restOf(step, this.shown[step][k] ?? null);
  }

  /** Is nothing in the way of this movement? */
  private free(p: Piece, place: Place): boolean {
    const { step, k } = p,
      { pose, chassis } = this;
    if (step === 'slide' && (!place.front || pose.arm > 0)) {
      return false;
    }
    if ((step === 'psu' || step === 'arm') && !(place.rear && (chassis.d > 500 || pose.slide === 0))) {
      return false;
    }
    if (step === 'psu' && this.cords[k === 0 ? 0 : 1] < 1) {
      return false;
    }
    if (this.goal(p) === 1 || isRow(step)) {
      return inTheWay(pose, step, { k, chassis }).length === 0 && !(step === 'heatsink' && this.under(k));
    }
    if (step === 'plate') {
      return true;
    }
    return [...PARTS, ...DOORS].every((x) => !stepsBefore(x.step, chassis).includes(step) || !this.isBusy(x));
  }

  /** Is the socket under this heatsink still open, while the heatsink wants to go back? */
  private under(k: number): boolean {
    return this.goal({ step: 'heatsink', k }) === 0 && this.at({ step: 'plate', k }) > 0;
  }

  /** Has it still a way to go? */
  private owes(p: Piece): boolean {
    return this.at(p) !== this.goal(p) || (isRow(p.step) && this.swaps(p.step, p.k));
  }

  /** The next thing to move; `place` null: whether or not it can now. */
  private next(place: Place | null = null): Piece | null {
    const can = (p: Piece): boolean => this.owes(p) && (place === null || this.free(p, place)),
      goes = (list: readonly Piece[], goal: 0 | 1): Piece | undefined =>
        list.find((p) => this.goal(p) === goal && can(p));
    return goes(DOORS, 1) ?? goes(PARTS.toReversed(), 1) ?? goes(PARTS, 0) ?? goes(DOORS.toReversed(), 0) ?? null;
  }

  /** The pace of a movement (its whole way in a second). */
  private pace({ step, k }: Piece): number {
    const wait = PARTS.filter((p) => isRow(p.step) && this.owes(p)).length,
      empty = isRow(step) && KEEPS.has(step) && this.shown[step][k] === null,
      way = isOpener(step) && !this.opened.has(step) ? MAKES_WAY : 1,
      many = Math.min(MOST, 1 + EACH * Math.max(0, wait - 1));
    return (Math.max(way, many) * (empty ? EMPTY : 1)) / SECONDS[step];
  }

  /** What the parts have open stays open after them: the player works on, and shuts it. */
  private keep(): void {
    for (const s of this.needed()) {
      if (isOpener(s) && s !== 'arm') {
        this.opened.add(s);
      }
    }
  }

  /** `dt` seconds go by. Returns whether something moved. */
  step(dt: number, place: Place): boolean {
    this.keep();
    this.idle = this.want === 'psu' || this.rowBusy('psu') ? 0 : this.idle + dt;
    let moved = this.plug(dt, place);
    if (!this.cur || !this.owes(this.cur)) {
      this.speed = 0;
      this.cur = this.next(place);
    }
    const p = this.cur;
    if (p) {
      moved = this.advance(p, dt, place) || moved;
    }
    if (p && !this.owes(p)) {
      this.cur = null;
    }
    return moved;
  }

  private advance(p: Piece, dt: number, { wear }: Place): boolean {
    const { step, k } = p,
      was = this.at(p);
    if (was === 1 && isRow(step) && this.swaps(step, k)) {
      const what = this.fit[step][k] ?? null;
      if (!wear(step, k, what)) {
        return false;
      }
      this.shown[step][k] = what;
      this.speed = 0;
      return true;
    }
    const way = this.goal(p) === 1 ? 1 : -1,
      gain = dt / GATHER;
    this.speed += Math.max(-gain, Math.min(gain, way - this.speed));
    const u = Math.max(0, Math.min(1, was + this.speed * this.pace(p) * dt));
    if (u === 0 || u === 1) {
      this.speed = 0;
    }
    this.to(p, u);
    return u !== was;
  }
}
