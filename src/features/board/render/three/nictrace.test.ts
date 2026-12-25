/* oxlint-disable import/max-dependencies -- it builds a card's lanes from its layout, its copper and its tab, and looks at them through a camera */
import { Group, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { BD, NIC_LEN, nicY, setLayoutTier } from '../layout/layout';
import { FADE_MS, MAX_MS, MIN_MS, tripMs } from '../wiring/busflow';
import { slotChain } from '../wiring/busmap';
import { cardWait, takeAsks } from '../wiring/cardtrip';
import type { Bus } from './accelbus';
import { STAND } from './card3d';
import type { LightEye } from './cardlight';
import type { CardFrame } from './gpu3d';
import { nicLanes } from './nicflow';
import { NIC_LANES, nicCopper } from './niccopper';
import { NicTraceView } from './nictrace';
import { tabOf } from './pcie';

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

const frame = (visual: string): CardFrame => {
  const y0 = nicY(0),
    x1 = BD.x + must(NIC_LEN[visual]);
  return { x0: BD.x, x1, xe: x1, y0, end: y0 + STAND.nic };
};
const lanesOf = (visual: string, slot = 0) => {
  const f = frame(visual);
  const tab = must(NIC_LANES[visual]);
  return nicLanes(nicCopper(visual, f, tabOf(0, f.x1, tab)), slot);
};
/** A camera straight over the card's copper, `up` units above it: near enough to see it lit, or far away. */
const over = (lanes: ReturnType<typeof lanesOf>, up = 600): LightEye => {
  const cam = new PerspectiveCamera(30, 1.6, 1, 1e6);
  cam.position.set(lanes.rect.x + lanes.rect.w / 2, -(lanes.rect.y + lanes.rect.h / 2), up);
  cam.updateMatrixWorld();
  return { cam, H: 900, dpr: 1, halo: true, rail: 0 };
};
const view = (visual = 'nic-gbe') => {
  setLayoutTier(3, 3);
  const v = new NicTraceView(),
    lanes = lanesOf(visual),
    parent = new Group();
  v.add('pcie0', lanes, { parent, z: 5 });
  return { v, lanes, parent, eye: over(lanes) };
};
const buses = (...way: [Bus, 1 | -1][]): Map<Bus, 1 | -1> => new Map(way);

describe("the network card's copper, alive", () => {
  it('has nothing lit until a frame leaves, and nothing for a card it was not given', () => {
    const { v, eye, parent } = view();
    v.frame(0, eye);
    expect(v.busy('pcie0')).toBe(false);
    expect(must(parent.children[0]).visible).toBe(false);
    expect(v.launch('pcie9', { dir: 'rx', at: 0, total: 1000 })).toBe(0);
    expect(v.busy('pcie9')).toBe(false);
    expect(v.lead('pcie9', 'tx')).toBe(0);
  });

  it('keeps the power rails plain copper but in the power view, where they glow while the card draws', () => {
    const { v, lanes, eye, parent } = view();
    expect(lanes.rails.length).toBeGreaterThan(0);
    const lit = (draw: number, rail: number): boolean => {
      v.power(new Map([['pcie0', draw]]));
      v.frame(0, { ...eye, rail });
      return must(parent.children[0]).visible;
    };
    const shows = [lit(0.5, 0), lit(0.5, 1), lit(0, 1), lit(0.5, 1), lit(0.5, 0)];
    expect(shows).toStrictEqual([false, true, false, true, false]);
  });

  it("times the copper before the die by the lanes' own length: the jack's pairs for a frame from the cable, the slot's for one from the host", () => {
    for (const visual of ['nic-gbe', 'nic-10g', 'nic-40g']) {
      const { v, lanes } = view(visual);
      expect(v.lead('pcie0', 'rx')).toBe(tripMs(lanes.media));
      expect(v.lead('pcie0', 'tx')).toBe(tripMs(lanes.host));
      for (const dir of ['rx', 'tx'] as const) {
        expect(v.lead('pcie0', dir), `${visual} ${dir}`).toBeGreaterThanOrEqual(MIN_MS);
        expect(v.lead('pcie0', dir), `${visual} ${dir}`).toBeLessThanOrEqual(MAX_MS);
      }
    }
  });

  it("runs a frame from the cable over the jack's pairs, then, once the die has passed it, out over the slot's, and the motherboard waits for all of it", () => {
    const { v, eye, parent, lanes } = view();
    v.frame(1000, eye);
    const lead = v.launch('pcie0', { dir: 'rx', at: 1000, total: 1200 }),
      out = lead + 1200 + tripMs(lanes.host);
    expect(lead).toBe(v.lead('pcie0', 'rx'));
    expect(takeAsks().at(-1)).toStrictEqual({ slot: 'pcie0', toCard: false, wait: out });
    v.frame(1000, eye);
    expect(must(parent.children[0]).visible).toBe(true);
    // (the trace stays lit a moment after the packet is there, then it is dark)
    v.frame(1000 + out + FADE_MS - 1, eye);
    expect(v.busy('pcie0')).toBe(true);
    v.frame(1000 + out + FADE_MS + 1, eye);
    expect(v.busy('pcie0')).toBe(false);
    expect(must(parent.children[0]).visible).toBe(false);
  });

  it("runs a frame the host sends over the motherboard first, then the slot's pairs, then, once the die has passed it, out over the jack's", () => {
    const { v, eye } = view();
    const lead = v.launch('pcie0', { dir: 'tx', at: 0, total: 1200 }),
      tail = tripMs(lanesOf('nic-gbe').media);
    expect(takeAsks().at(-1)).toStrictEqual({ slot: 'pcie0', toCard: true, wait: 0 });
    expect(lead).toBeGreaterThanOrEqual(v.lead('pcie0', 'tx') + MIN_MS);
    v.frame(0, eye);
    expect(v.busy('pcie0')).toBe(true);
    // (the slot's pairs have faded, the jack's are not on yet: the run is waiting for the die)
    v.frame(lead + FADE_MS + 1, eye);
    expect(v.busy('pcie0')).toBe(true);
    v.frame(lead + 1200 + tail + FADE_MS - 1, eye);
    expect(v.busy('pcie0')).toBe(true);
    v.frame(lead + 1200 + tail + FADE_MS + 1, eye);
    expect(v.busy('pcie0')).toBe(false);
  });

  it("keeps each card's packets on its own copper", () => {
    const { v, eye } = view();
    v.add('pcie1', lanesOf('nic-10g', 1), { parent: new Group(), z: 5 });
    v.launch('pcie1', { dir: 'rx', at: 0, total: 1000 });
    v.frame(0, eye);
    expect(v.busy('pcie1')).toBe(true);
    expect(v.busy('pcie0')).toBe(false);
  });

  it('is not drawn from far away, where its packets still age, and is dark at once when the machine goes off', () => {
    const { v, lanes, parent } = view(),
      far = over(lanes, 60_000);
    const lead = v.launch('pcie0', { dir: 'rx', at: 0, total: 1000 });
    v.frame(10, far);
    expect(v.busy('pcie0')).toBe(true);
    expect(must(parent.children[0]).visible).toBe(false);
    v.frame(lead + 1000 + MAX_MS + FADE_MS + 20, far);
    expect(v.busy('pcie0')).toBe(false);
    v.launch('pcie0', { dir: 'rx', at: 5000, total: 1000 });
    v.still();
    expect(v.busy('pcie0')).toBe(false);
  });

  it("takes a card's copper and its light away with the card (a patched machine), and keeps the other card's", () => {
    const { v, eye, parent } = view(),
      card = new Group(),
      stays = new Group();
    card.add(parent);
    v.add('pcie1', lanesOf('nic-gbe', 1), { parent: stays, z: 5 });
    v.launch('pcie0', { dir: 'rx', at: 0, total: 1000 });
    v.launch('pcie1', { dir: 'rx', at: 0, total: 1000 });
    v.frame(10, eye);
    v.leave([card]);
    expect(parent.children).toHaveLength(0);
    expect(stays.children).toHaveLength(1);
    expect(v.busy('pcie0')).toBe(false);
    expect(v.lead('pcie0', 'rx')).toBe(0);
    expect(v.busy('pcie1')).toBe(true);
    v.clear();
    expect(stays.children).toHaveLength(0);
  });
});

describe("a graphics card's or an AI card's copper, alive", () => {
  it("lights a bus when the die's view tells of a word on it, at most once in a while, and only while the copper is seen", () => {
    const { v, eye } = view('nic-10g');
    v.trip('pcie0', buses(['mem', 1])); // (not seen yet: nothing is lit)
    expect(v.busy('pcie0')).toBe(false);
    v.frame(1000, eye);
    v.trip('pcie0', buses(['mem', 1]));
    expect(v.busy('pcie0')).toBe(true);
    // (one word more in the same moment is the same light)
    v.trip('pcie0', buses(['mem', 1]));
    v.frame(1000 + FADE_MS + MAX_MS + 1, eye);
    expect(v.busy('pcie0')).toBe(false);
    v.trip('pcie9', buses(['host', 1])); // (no such card)
    expect(v.busy('pcie9')).toBe(false);
  });

  it('runs a word from the host as one trip: the motherboard first, then the slot to the die, then the die to the memory', () => {
    const { v, eye, lanes } = view('nic-10g'),
      card = tripMs(lanes.host) + tripMs(lanes.media) + FADE_MS;
    v.frame(0, eye);
    v.trip('pcie0', buses(['mem', 1], ['host', 1]));
    // (the light on the card is over later than the card's own runs take: it waited for the board's)
    v.frame(card + MIN_MS - 1, eye);
    expect(v.busy('pcie0')).toBe(true);
    v.frame(card + 3 * MAX_MS, eye);
    expect(v.busy('pcie0')).toBe(false);
  });

  it('runs a word back out of the memory at once: the memory, then the way to the slot', () => {
    const { v, eye, lanes } = view('nic-10g'),
      card = tripMs(lanes.host) + tripMs(lanes.media) + FADE_MS;
    v.frame(0, eye);
    v.trip('pcie0', buses(['host', -1], ['mem', -1]));
    // (the motherboard's trace starts as the word reaches the fingers)
    expect(cardWait(slotChain('pcie0', false))).toBe(card - FADE_MS);
    v.frame(card - 1, eye);
    expect(v.busy('pcie0')).toBe(true);
    v.frame(card + 1, eye);
    expect(v.busy('pcie0')).toBe(false);
  });

  it('streams for as long as the host copies words, and stops with the copy', () => {
    const { v, eye } = view('nic-10g');
    v.frame(0, eye);
    v.stream(new Map([['pcie0', buses(['host', 1], ['mem', 1])]]));
    const seen = [0, 5000, 10_000].map((t) => {
      v.frame(t, eye);
      return v.busy('pcie0');
    });
    expect(seen).toStrictEqual([true, true, true]);
    expect(takeAsks().slice(-3)).toStrictEqual([
      { slot: 'pcie0', toCard: true, wait: 0 },
      { slot: 'pcie0', toCard: true, wait: 0 },
      { slot: 'pcie0', toCard: true, wait: 0 },
    ]);
    v.stream(new Map());
    v.frame(20_000, eye);
    expect(v.busy('pcie0')).toBe(false);
  });
});
