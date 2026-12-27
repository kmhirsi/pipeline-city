// The almanac's Calculation entries (the `maths` group of `DEX_GROUPS` in catalog.ts), in the order the collection shows them: the jobs that need numbers with a fraction.

import type { DexEntry } from './types';

type Tip = DexEntry['tips'][number];

const CHIP: Tip = {
  part: 'fpu',
  short: 'Maths coprocessor',
  text: 'The CPU only knows whole numbers: it spends 40 to 300 instructions on every sum with a fraction. A maths coprocessor in the helper slot does the same sum in 6 to 24 cycles.',
};
const CLOCK: Tip = {
  part: 'clock',
  short: 'Higher CPU clock',
  text: 'With or without the coprocessor, all the work is done at the CPU clock: a faster CPU shortens every step.',
};
const NO_RAM: Tip = {
  part: 'ram',
  short: 'Faster RAM no help',
  none: true,
  text: 'The few numbers it works on stay close to the CPU: faster RAM or a cache module changes almost nothing.',
};

export const MATHS_ENTRIES: readonly DexEntry[] = [
  {
    id: 'loan',
    name: 'Loan plan',
    cls: 'cli',
    template: 'cli.loan',
    level: 5,
    weight: 1,
    payMul: 0.35,
    boost: '5x faster with a maths coprocessor',
    blurb: 'Follow a loan month by month: add the interest, take the payment.',
    stresses: ['numbers with a fraction', 'CPU clock'],
    footprint: 'a few numbers at 0x4000',
    tips: [CHIP, CLOCK, NO_RAM],
  },
  {
    id: 'wave',
    name: 'Curve plot',
    cls: 'cli',
    template: 'cli.wave',
    level: 5,
    weight: 1,
    payMul: 0.35,
    boost: '5x faster with a maths coprocessor',
    blurb: 'Draw a wave on the monitor: work out the height of each point from the two before it.',
    stresses: ['numbers with a fraction', 'CPU clock'],
    footprint: 'a few numbers at 0x4000',
    tips: [CHIP, CLOCK, NO_RAM],
  },
  {
    id: 'orbit',
    name: 'Orbit',
    cls: 'cli',
    template: 'cli.orbit',
    level: 6,
    weight: 1,
    payMul: 0.35,
    boost: '6x faster with a maths coprocessor',
    blurb: 'Move a planet around its star in small steps, with the pull worked out at each one.',
    stresses: ['numbers with a fraction', 'divisions', 'CPU clock'],
    footprint: 'a few numbers at 0x4000',
    tips: [
      CHIP,
      {
        part: 'cpu',
        short: 'Wider CPU, a little',
        text: 'Without the coprocessor a division is a loop of 25 turns that each need the last one: a wider CPU overlaps only the steps inside a turn.',
      },
      NO_RAM,
    ],
  },
];
