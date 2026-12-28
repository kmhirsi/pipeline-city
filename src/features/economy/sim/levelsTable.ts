// Player levels table and unlock info (docs/PROGRESSION.md). Balance numbers for LEVELS live here.

import { BOARD_TIERS, CASE_TIERS, getSpec } from '../../board/sim';
import { getIspSpec, getRouterSpec } from '../../network/sim';
import { getOsSpec } from '../../os/sim';
import type { JobClassId } from './levelsClasses';
import { RACK_OFFERS, SECOND_PC } from './machineOffers';
import { getSiteOffer } from '../../site/sim/siteOffers';

export interface LevelDef {
  level: number;
  name: string;
  /** Client base needed to be at this level. */
  threshold: number;
  /** Multiplies the reputation target, the key deadline and the give-up turnaround. */
  patienceMul: number;
  /** Multiplies every payout. */
  payMul: number;
  /** Percent of arrivals per class (rows sum to 100). */
  mix: Partial<Record<JobClassId, number>>;
  /** Offer ids that become buyable here (spec ids, `boardN`, `osN`). */
  unlocks: string[];
}

export const LEVELS: readonly LevelDef[] = [
  {
    level: 1,
    name: 'Garage Bench',
    threshold: 0,
    patienceMul: 4,
    payMul: 1,
    mix: { cli: 100 },
    unlocks: ['cpu1', 'ram1', 'cooler1', 'fan120', 'psu1', 'vsink0'],
  },
  {
    level: 2,
    name: 'Hobby Shop',
    threshold: 3,
    patienceMul: 4,
    payMul: 1.03,
    mix: { cli: 100 },
    unlocks: ['vsink1', 'rsink0', 'hdd0', 'case1', 'board1'],
  },
  {
    level: 3,
    name: 'Local Gigs',
    threshold: 6,
    patienceMul: 3,
    payMul: 1.06,
    mix: { cli: 100 },
    unlocks: ['ssd1', 'os1', 'ram1b'],
  },
  {
    level: 4,
    name: 'Small Office',
    threshold: 9,
    patienceMul: 2.4,
    payMul: 1.09,
    mix: { cli: 85, web: 15 },
    unlocks: ['router1', 'isp1'],
  },
  {
    level: 5,
    name: 'Storefront',
    threshold: 40,
    patienceMul: 2,
    payMul: 1.12,
    mix: { cli: 32, maths: 8, scan: 25, db: 20, web: 15 },
    unlocks: ['cpu2', 'isp2', 'ram2', 'rsink1', 'cache1', 'fpu1'],
  },
  {
    level: 6,
    name: 'Neighbourhood',
    threshold: 110,
    patienceMul: 1.7,
    payMul: 1.15,
    mix: { cli: 27, maths: 10, scan: 23, db: 22, web: 18 },
    unlocks: ['cooler2', 'rad1', 'case2', 'board2', 'psu2', 'cpu3u', 'nvme2u'],
  },
  {
    level: 7,
    name: 'District',
    threshold: 155,
    patienceMul: 1.45,
    payMul: 1.18,
    mix: { cli: 23, maths: 10, scan: 22, db: 24, web: 21 },
    unlocks: ['nvme2', 'cooler2k', 'vsink2', 'rsink2', 'fan40', 'rad2', 'fan92x', 'fan120x', 'router2', 'nic1'],
  },
  {
    level: 8,
    name: 'Town Hub',
    threshold: 215,
    patienceMul: 1.25,
    payMul: 1.21,
    mix: { cli: 20, maths: 8, scan: 22, db: 25, web: 25 },
    unlocks: ['cpu3', 'os2'],
  },
  {
    level: 9,
    name: 'Business Park',
    threshold: 285,
    patienceMul: 1.05,
    payMul: 1.24,
    mix: { cli: 17, maths: 8, scan: 18, db: 20, web: 22, secure: 15 },
    unlocks: ['tpm1', 'ram3', 'case3', 'fan140', 'fan140x', 'board3', 'isp3', 'cpu2f', 'cpu2m', 'cpu2d'],
  },
  {
    level: 10,
    name: 'Tech Quarter',
    threshold: 355,
    patienceMul: 0.9,
    payMul: 1.27,
    mix: { cli: 15, maths: 7, scan: 17, db: 17, web: 20, secure: 12, gpu: 12 },
    unlocks: ['pc2', 'gpu1', 'psu3'],
  },
  {
    level: 11,
    name: 'Campus',
    threshold: 425,
    patienceMul: 0.9,
    payMul: 1.3,
    mix: { cli: 14, maths: 6, scan: 14, db: 16, web: 22, secure: 14, gpu: 14 },
    unlocks: ['cpu4', 'rad3', 'router3', 'nic2', 'cpu3f', 'cpu3m', 'ram4', 'cpu3t', 'cpu4h'],
  },
  {
    level: 12,
    name: 'Data Annex',
    threshold: 500,
    patienceMul: 0.9,
    payMul: 1.34,
    mix: { cli: 13, maths: 5, scan: 13, db: 14, web: 21, secure: 12, gpu: 12, npu: 10 },
    unlocks: ['npu1', 'gpu2u', 'board6'],
  },
  {
    level: 13,
    name: 'Colocation',
    threshold: 575,
    patienceMul: 0.9,
    payMul: 1.38,
    mix: { cli: 11, maths: 5, scan: 11, db: 14, web: 21, secure: 12, gpu: 13, npu: 13 },
    unlocks: ['tpm2', 'os3', 'cpu4f', 'cpu4m', 'cpu3z', 'ram5', 'switch8'],
  },
  {
    level: 14,
    name: 'Compute Floor',
    threshold: 650,
    patienceMul: 0.9,
    payMul: 1.42,
    mix: { cli: 10, maths: 4, scan: 9, db: 12, web: 19, secure: 11, gpu: 13, npu: 14, hpc: 8 },
    unlocks: [
      'cpu5s',
      'cpu5h',
      'gpu2',
      'isp4',
      'os4',
      'rack1',
      'server1',
      'board4',
      'cpus1',
      'heats1',
      'psus1',
      'fan80s',
    ],
  },
  {
    level: 15,
    name: 'Enterprise',
    // From here on the steps grow with the servers, so that what a level opens comes when the money for it does.
    threshold: 850,
    patienceMul: 0.9,
    payMul: 1.42,
    mix: { cli: 8, maths: 4, scan: 8, db: 12, web: 19, secure: 11, gpu: 13, npu: 14, hpc: 11 },
    unlocks: ['psu4', 'cpu4w', 'cpus2', 'psus2', 'heats2', 'fan80h', 'rams1', 'hdds1', 'ssds1', 'ssds2k', 'gpu2z'],
  },
  {
    level: 16,
    name: 'Hyperscale',
    threshold: 1200,
    patienceMul: 0.9,
    payMul: 1.42,
    mix: { cli: 7, maths: 3, scan: 7, db: 13, web: 21, secure: 11, gpu: 14, npu: 14, hpc: 10 },
    unlocks: [
      'gpu3',
      'npu2',
      'raid2',
      'cpus3',
      'rack2',
      'server2',
      'circuit20',
      'aircon1',
      'nics1',
      'nvmes1',
      'gpus1',
      'npus1',
      'board7',
    ],
  },
  {
    level: 17,
    name: 'Metro Grid',
    threshold: 2000,
    patienceMul: 0.9,
    payMul: 1.42,
    mix: { cli: 6, maths: 3, scan: 6, db: 14, web: 21, secure: 11, gpu: 14, npu: 15, hpc: 10 },
    unlocks: ['nic3', 'router4', 'board5', 'rams2', 'fan80c', 'psus3', 'nics2', 'aircon2'],
  },
  {
    level: 18,
    name: 'Metropolis',
    threshold: 3200,
    patienceMul: 0.9,
    payMul: 1.42,
    mix: { cli: 6, maths: 2, scan: 5, db: 13, web: 21, secure: 11, gpu: 15, npu: 17, hpc: 10 },
    unlocks: ['isp5', 'rams3', 'heats3', 'gpus2', 'npus2', 'nics3'],
  },
];

export const MAX_LEVEL = LEVELS.length;

/** Items of the start crate: level 1, never gated. */
export const START_CRATE: readonly string[] = ['cpu0', 'ram0', 'psu0', 'cooler0', 'fan92', 'board0'];

/** Level a purchasable id unlocks at: 1 for the start crate and for anything the table does not list. */
export function unlockLevelOf(id: string): number {
  for (const l of LEVELS) {
    if (l.unlocks.includes(id)) {
      return l.level;
    }
  }
  return 1;
}

export interface ItemInfo {
  id: string;
  name: string;
  kind: string;
  planned: boolean;
}

/** Name and kind of an unlock-table id (real spec, board tier, OS). */
export function itemInfo(id: string): ItemInfo {
  if (id === SECOND_PC.id) {
    return { id, name: SECOND_PC.name, kind: 'pc', planned: false };
  }
  const rack = RACK_OFFERS.find((o) => o.id === id);
  if (rack) {
    return { id, name: rack.name, kind: 'rack', planned: false };
  }
  const site = getSiteOffer(id);
  if (site) {
    return { id, name: site.name, kind: 'room', planned: false };
  }
  const board = /^board(?<tier>[0-9]+)$/u.exec(id);
  if (board) {
    return { id, name: BOARD_TIERS[Number(board[1])]?.name ?? id, kind: 'board', planned: false };
  }
  const pcCase = /^case(?<tier>[0-9]+)$/u.exec(id);
  if (pcCase) {
    return { id, name: CASE_TIERS[Number(pcCase[1])]?.name ?? id, kind: 'case', planned: false };
  }
  const router = getRouterSpec(id);
  if (router) {
    return { id, name: router.name, kind: 'router', planned: false };
  }
  const isp = getIspSpec(id);
  if (isp) {
    return { id, name: `${isp.name} plan`, kind: 'isp', planned: false };
  }
  const os = getOsSpec(id);
  if (os) {
    return { id, name: os.name, kind: 'os', planned: os.later === true };
  }
  const spec = getSpec(id);
  return { id, name: spec?.name ?? id, kind: spec?.kind ?? '?', planned: false };
}
