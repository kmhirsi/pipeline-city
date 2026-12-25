import { describe, expect, it } from 'vitest';
import { chipsetChain, driveChain, slotChain } from './busmap';
import { askBoard, cardLeads, cardWait, leadBoard, setCardOut, takeAsks } from './cardtrip';

describe('a card that leads the board', () => {
  it('leads for as long as its light runs', () => {
    leadBoard('pcie2', 1000);
    expect([cardLeads('pcie2', 1100), cardLeads('pcie2', 9000), cardLeads('pcie3', 1100)]).toStrictEqual([
      true,
      false,
      false,
    ]);
  });

  it('gives each ask once, and keeps only the newest while no board takes them', () => {
    takeAsks();
    for (let k = 0; k < 40; k++) {
      askBoard({ slot: 'pcie2', toCard: true, wait: k });
    }
    const got = takeAsks();
    expect(got).toHaveLength(16);
    expect(got.at(-1)?.wait).toBe(39);
    expect(takeAsks()).toStrictEqual([]);
  });
});

describe("the motherboard's wait for a card", () => {
  it('holds a word that comes out of the slot for as long as the card takes', () => {
    setCardOut('pcie1', 420);
    expect(cardWait(slotChain('pcie1', false))).toBe(420);
    setCardOut('pcie1', 0);
    expect(cardWait(slotChain('pcie1', false))).toBe(0);
  });

  it('holds nothing else: a word toward the card, a slot that told nothing, a drive, the chipset, no hop at all', () => {
    setCardOut('pcie1', 420);
    const others = [
      slotChain('pcie1', true),
      slotChain('pcie0', false),
      driveChain('m20', false),
      chipsetChain(false),
      [],
    ];
    expect(others.map((hops) => cardWait(hops))).toStrictEqual([0, 0, 0, 0, 0]);
  });
});
