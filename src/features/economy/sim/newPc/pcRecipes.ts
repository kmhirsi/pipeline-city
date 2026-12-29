// The builds that the shop suggests for a new PC (GAME.md "The second PC"): the best one that the level opens and the money pays. Pure.
import type { BuildLayout } from '../../../board/sim/buildspecs';
import { basicFan, caseMounts, CASE_TIERS } from '../../../board/sim/specs';
import { planCopy } from '../copyPlan';
import { LOW_PC } from '../machineOffers';

interface Recipe {
  caseTier: number;
  boardTier: number;
  parts: BuildLayout['parts'];
  os: number;
}

const one = (spec: string, slot: string): BuildLayout['parts'][number] => ({ spec, slot });
const BLOWERS = [one('fan120', 'cooler0.fan0'), one('fan120', 'cooler0.fan1')];
const TOP_FANS = [one('fan140', 'top0'), one('fan140', 'top1')];
const core = (cpu: string, cooler: string, ram: string): BuildLayout['parts'] => [
  one(cpu, 'cpu0'),
  one(cooler, 'cooler0'),
  one(ram, 'dimm0'),
];
const BIG = [one('psu2', 'atx-plus0'), one('nvme2', 'm20')];

/** From the best to the plainest. Each one has no fault and stays cool at full load (`newPc.test.ts`). */
const RECIPES: readonly Recipe[] = [
  {
    caseTier: 3,
    boardTier: 3,
    parts: [...core('cpu5s', 'cooler2', 'ram4'), one('rad3', 'rad-top'), ...TOP_FANS, one('fan140', 'rear'), ...BIG],
    os: 4,
  },
  {
    caseTier: 3,
    boardTier: 3,
    parts: [...core('cpu3t', 'cooler2', 'ram4'), one('rad1', 'rad-top'), ...TOP_FANS, ...BIG],
    os: 3,
  },
  {
    caseTier: 3,
    boardTier: 3,
    parts: [...core('cpu4', 'cooler2', 'ram2'), one('rad1', 'rad-top'), ...TOP_FANS, ...BIG],
    os: 2,
  },
  { caseTier: 3, boardTier: 3, parts: [...core('cpu2d', 'cooler2k', 'ram2'), ...BLOWERS, ...BIG], os: 2 },
  {
    caseTier: 2,
    boardTier: 2,
    parts: [
      ...core('cpu3', 'cooler2k', 'ram2'),
      one('fan120', 'cooler0.fan0'),
      one('psu2', 'atx-plus0'),
      one('nvme2', 'm20'),
    ],
    os: 2,
  },
  {
    caseTier: 2,
    boardTier: 2,
    parts: [...core('cpu3', 'cooler1', 'ram2'), ...BLOWERS, one('psu2', 'atx-plus0'), one('ssd1', 'sata0')],
    os: 1,
  },
];

/** The two basic fans at the front of a case. */
const frontFans = (caseTier: number): BuildLayout['parts'] =>
  caseMounts(caseTier)
    .slice(0, 2)
    .map((slot) => ({ spec: basicFan(CASE_TIERS[caseTier]?.fanSize ?? 120).id, slot }));

/** Every build that the shop suggests, the best first. */
export const PC_BUILDS: readonly BuildLayout[] = [
  ...RECIPES.map(({ caseTier, boardTier, parts, os }) => ({
    caseTier,
    boardTier,
    parts: [...frontFans(caseTier), ...parts],
    os,
  })),
  LOW_PC,
];

/** The share of the money that a suggested build takes at most: one PC does not take all that the player has. */
const SHARE = 2 / 3;

/** The best build that the level opens for a part of the money; when none, the plainest one, to buy or to save for. */
export const suggestedPc = (stock: Omit<Parameters<typeof planCopy>[0], 'layout'>): BuildLayout =>
  PC_BUILDS.find((layout) => planCopy({ ...stock, layout, money: stock.money * SHARE }).why === null) ?? LOW_PC;
