// The cards' copper, alive (docs/render/net.md "Inside the NIC and the router"): the lit lanes of a network card (`nicLanes`), a graphics card and an AI card (`accelLanes`). Each card has a
// `CardLight` (cardlight.ts): the board's own `BusFlow` and `TraceLight`, in the board's own colours (`busLight`), so a message on a card is the one that ran on the motherboard. Only what moves lights:
// a network card's frames as the die's view launches them (`NicView.onLaunch`: the same real counters, the same pace), so the copper and the die are one trip (from the cable: the jack's pairs, then the
// die; from the host: the slot's pairs, the die, then the jack's pairs out), and the words on an accelerator's buses (`trip`), one leg after the other. A quiet card, or a machine that is off, is dark.
import type * as threeTypes from 'three';
import { STREAM_GAP } from '@/core/render/live/consts';
import type { NicDir } from '@/features/network/render/nic/nicroute';
import { tripMs } from '../wiring/busflow';
import { busLight } from '../wiring/buslight';
import { slotChain } from '../wiring/busmap';
import { askBoard, boardMs, cardWait, leadBoard, setCardOut } from '../wiring/cardtrip';
import type { Bus } from './accelbus';
import { CardLight } from './cardlight';
import type * as cardlightTypes from './cardlight';
import type { NicLanes } from './nicflow';

/** The width the packets name (layout units); the light keeps to the copper's own. */
const LIT_W = 4;
/** The least time between two packets of one bus of a card (ms of the view's clock): a busy card shows a stream, not a wall. */
const PULSE_GAP = 160;

interface Card {
  lanes: NicLanes;
  at: cardlightTypes.CopperAt;
  light: CardLight;
  /** How long a message takes on the motherboard before it is in the slot (ms). */
  board: number;
  /** When each bus last had a packet (the view's clock). */
  last: Record<Bus, number>;
  /** When the host last copied a block (`copy`). */
  block: number;
}

/** The legs of a word's way, in the order it takes them: in from the slot, then the memory; or out of the memory, then to the slot. */
const legsOf = (buses: ReadonlyMap<Bus, 1 | -1>): Bus[] =>
  (buses.get('host') === 1 ? (['host', 'mem'] as const) : (['mem', 'host'] as const)).filter((b) => buses.has(b));

export class NicTraceView {
  private readonly cards = new Map<string, Card>();
  /** The clock of the last frame (`frame`): a packet told of between frames leaves at it. */
  private clock = 0;
  private copies: ReadonlyMap<string, ReadonlyMap<Bus, 1 | -1>> = new Map();

  /** All the cards' copper goes (a new scene: each card brings its lanes again, `add`). */
  clear(): void {
    for (const slot of this.cards.keys()) {
      this.remove(slot);
    }
  }

  /** A card's lanes, and where its copper stands: its light stands there, dark, from now on. */
  add(slot: string, lanes: NicLanes, at: cardlightTypes.CopperAt): void {
    this.remove(slot);
    this.cards.set(slot, {
      lanes,
      at,
      light: new CardLight(lanes, at),
      board: boardMs(slot),
      last: { host: -1e9, mem: -1e9 },
      block: -1e9,
    });
  }

  private remove(slot: string): void {
    this.cards.get(slot)?.light.dispose();
    this.cards.delete(slot);
  }

  /** The cards taken out of a patched machine (the ones that stand under one of `gone`): their copper goes, and its light with it. */
  leave(gone: readonly threeTypes.Object3D[]): void {
    const out = new Set(gone);
    for (const [slot, { at }] of this.cards) {
      let under = false;
      for (let o: threeTypes.Object3D | null = at.parent; o && !under; o = o.parent) {
        under = out.has(o);
      }
      if (under) {
        this.remove(slot);
      }
    }
  }

  /** The machine is off: every card's copper is dark at once. */
  still(): void {
    for (const c of this.cards.values()) {
      c.light.flow.clear();
    }
  }

  /** What each slot's card draws (`railLevels`): its rails glow by it in the power view. */
  power(draws: ReadonlyMap<string, number>): void {
    for (const [slot, c] of this.cards) {
      c.light.draw = draws.get(slot) ?? 0;
    }
  }

  /** How long the copper before the die takes (ms) for frames going `dir`: the jack's pairs for one that comes in from the cable, the slot's for one the host sends. 0 for a card with none. */
  lead(slot: string, dir: NicDir): number {
    const c = this.cards.get(slot);
    return c ? tripMs(dir === 'rx' ? c.lanes.media : c.lanes.host) : 0;
  }

  /**
   * A frame leaves at game time `at` and takes `total` ms in the die (`NicView.fly`). It comes in from the cable (`rx`): the jack's pairs run toward the controller, and once the die has passed it the
   * slot's pairs run to the fingers, then the motherboard's (`askBoard`). The host sends it (`tx`): the motherboard's own traces run first, then the slot's pairs toward the controller, the die, the
   * jack's pairs out. Returns how long all the copper before the die takes, which the die's packets wait.
   */
  launch(slot: string, { dir, at, total }: { dir: NicDir; at: number; total: number }): number {
    const c = this.cards.get(slot);
    if (!c) {
      return 0;
    }
    const { flow } = c.light,
      board = dir === 'tx' ? c.board : 0,
      lead = board + this.lead(slot, dir),
      cable = { lanes: c.lanes.media, color: busLight('lan'), now: at, w: LIT_W },
      host = { lanes: c.lanes.host, color: busLight('pcie'), now: at, w: LIT_W };
    if (dir === 'rx') {
      flow.send({ ...cable, dir: 1 });
      const out = flow.send({ ...host, dir: -1, delay: lead + total });
      askBoard({ slot, toCard: false, wait: lead + total + out });
    } else {
      askBoard({ slot, toCard: true, wait: 0 });
      flow.send({ ...host, dir: 1, delay: board });
      flow.send({ ...cable, dir: -1, delay: lead + total });
    }
    return lead;
  }

  /** The cards the host copies words into, or out of, for as long as the snapshots say so (`copiesOf`): a block every `STREAM_GAP` ms, on the motherboard and on the card's buses. */
  stream(copies: ReadonlyMap<string, ReadonlyMap<Bus, 1 | -1>>): void {
    this.copies = copies;
  }

  /**
   * A word crosses a graphics card's or an AI card's `buses` (the die's view told of it: `GpuView.onTraffic`, `NpuCardView.onTraffic`): `host` 1 runs the slot's receive lines from the fingers to the
   * die, once the motherboard's own traces have brought it to the slot; `mem` 1 runs from the die to the memory; -1 is the way back. The legs follow each other. A bus has a packet at most every `PULSE_GAP` ms.
   */
  trip(slot: string, buses: ReadonlyMap<Bus, 1 | -1>): void {
    const c = this.cards.get(slot);
    if (!c || !c.light.seen) {
      setCardOut(slot, 0);
      return;
    }
    let delay = buses.get('host') === 1 ? c.board : 0;
    if (buses.get('host') === -1) {
      // (the motherboard's trace waits for the word to come out of the card)
      setCardOut(slot, tripMs(c.lanes.host) + (buses.has('mem') ? tripMs(c.lanes.media) : 0));
    }
    for (const bus of legsOf(buses)) {
      const lanes = bus === 'host' ? c.lanes.host : c.lanes.media;
      if (lanes.length === 0 || this.clock - c.last[bus] < PULSE_GAP) {
        continue;
      }
      c.last[bus] = this.clock;
      const color = busLight(bus === 'host' ? 'pcie' : 'mem'),
        dir = buses.get(bus) ?? 1;
      delay += c.light.flow.send({ lanes, dir, color, now: this.clock, w: LIT_W, delay });
    }
  }

  /** Whether a card's copper has a packet on it (or one due): a quiet card has nothing to draw. */
  busy(slot: string): boolean {
    return this.cards.get(slot)?.light.flow.busy ?? false;
  }

  /** Per frame, at the view's clock `now` (game ms: it holds while the game is paused, so the packets do). A card that is not seen only lets its packets age. */
  frame(now: number, eye: cardlightTypes.LightEye): void {
    this.clock = now;
    const wall = performance.now();
    for (const [slot, c] of this.cards) {
      leadBoard(slot, wall);
      this.copy(slot, c);
      c.light.frame(now, eye);
    }
  }

  /** The next block the host copies, when it is due: the board's half (whether the card is seen or not), then the card's. */
  private copy(slot: string, c: Card): void {
    const buses = this.copies.get(slot);
    if (!buses || this.clock - c.block < STREAM_GAP) {
      return;
    }
    c.block = this.clock;
    this.trip(slot, buses);
    const toCard = buses.get('host') === 1;
    askBoard({ slot, toCard, wait: toCard ? 0 : cardWait(slotChain(slot, false)) });
  }
}
