import { describe, expect, it } from 'vitest';
import { busesOf, copiesOf } from './accelbus';

const hop = (from: string, to: string, reverse = false) => ({ link: { from, to }, reverse });

describe('the copies the host makes', () => {
  it('runs both buses in while words go into a card, out while they come back, and none while it computes', () => {
    const got = copiesOf([
      { slot: 'pcie0', phase: 'in' },
      { slot: 'pcie1', phase: 'out' },
      { slot: 'pcie2', phase: 'run' },
      { slot: 'pcie3', phase: 'idle' },
    ]);
    expect([...got].map(([slot, b]) => [slot, b.get('host'), b.get('mem')])).toStrictEqual([
      ['pcie0', 1, 1],
      ['pcie1', -1, -1],
    ]);
    expect(copiesOf().size).toBe(0);
  });
});

describe("a card's buses", () => {
  it('a launch over the host link runs the receive lines inward, its answer back out', () => {
    expect([...busesOf([hop('pcie', 'launch'), hop('launch', 'pc')])]).toStrictEqual([['host', 1]]);
    expect([...busesOf([hop('host', 'ctl')])]).toStrictEqual([['host', 1]]);
    expect([...busesOf([hop('host', 'ctl', true)])]).toStrictEqual([['host', -1]]);
  });

  it('a store reaches the card memory (toward the memory die), a load comes from it', () => {
    expect([...busesOf([hop('lanes', 'dram')])]).toStrictEqual([['mem', 1]]);
    expect([...busesOf([hop('lanes', 'dram', true)])]).toStrictEqual([['mem', -1]]);
    expect([...busesOf([hop('cardmem', 'tiles')])]).toStrictEqual([['mem', -1]]);
  });

  it("a CPU word into the AI card's memory crosses the host link and the memory bus; a route inside the die touches neither", () => {
    const b = busesOf([hop('host', 'cardmem')]);
    expect(b.get('host')).toBe(1);
    expect(b.get('mem')).toBe(1);
    expect(busesOf([hop('fetch', 'decode'), hop('regs', 'lanes')]).size).toBe(0);
  });
});
