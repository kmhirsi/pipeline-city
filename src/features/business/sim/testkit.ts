// Shared rigs of the business tests, and the players of the balance study (not a test file).

import { must } from '@/core/sim/must';
import { fanSlots, specList } from '../../board/sim';
import type { EconomyConfig } from '../../economy/sim/economy';
import { LEVELS } from '../../economy/sim/levels';
import { Game } from '@/worker/game/game';
import { MINUTE } from './config';
import type { MarketSnap } from './snapTypes';
import type { ClientType } from './types';

/** The parts of a sensible PC at each level of the study: a list of ids to buy and fit, after the case, the board and the fans. */
interface Rig {
  board: number;
  parts: readonly string[];
  ram: string;
  sticks?: number;
  router: number;
  isp: number;
}

const L5: Rig = { board: 2, parts: ['psu2', 'cpu1', 'cooler1', 'ssd1', 'os1'], ram: 'ram2', router: 1, isp: 1 };
const L6: Rig = { ...L5, parts: ['psu2', 'cpu2', 'cooler1', 'ssd1', 'os1'], isp: 2 };
const L7: Rig = { ...L6, parts: ['psu2', 'cpu2', 'cooler1', 'nvme2', 'os1'], router: 2 };
const L8: Rig = { ...L7, board: 2, parts: ['psu2', 'cpu3', 'cooler1', 'nvme2', 'os1'] };
const L9: Rig = {
  board: 3,
  parts: ['psu2', 'cpu3', 'cooler2', 'nvme2', 'os1', 'tpm1'],
  ram: 'ram3',
  sticks: 2,
  router: 2,
  isp: 3,
};
const L10: Rig = { ...L9, parts: ['psu3', 'cpu3', 'cooler2', 'nvme2', 'os1', 'tpm1', 'gpu1'] };
const RIGS: Readonly<Record<number, Rig>> = { 5: L5, 6: L6, 7: L7, 8: L8, 9: L9, 10: L10 };

/** The same PC with one thing missing, so that it cannot run one type of work: too little memory for Data, or no security module. */
const weakType = (level: number): 'data' | 'secure' => (level < 9 ? 'data' : 'secure');
const weaken = (r: Rig, level: number): Rig =>
  weakType(level) === 'data' ? { ...r, ram: 'ram1' } : { ...r, parts: r.parts.filter((p) => p !== 'tpm1') };

/** The work a shop can be built for. */
export type Craft = 'maths' | 'data' | 'web';

const add = (r: Rig, id: string): Rig => ({ ...r, parts: [...r.parts, id] });

/** A network card, from the level that sells it: the port of a smaller board holds up the work that moves much data. */
const wired = (r: Rig, level: number): Rig => (level < 7 ? r : add(r, 'nic1'));

/** The same PC with the parts for one type of work, as a player of that level can buy them. Only the smaller boards have the slot for a coprocessor, so a maths shop keeps one. */
const FITTED: Readonly<Record<Craft, (r: Rig, level: number) => Rig>> = {
  maths: (r, level) => wired({ ...add(r, 'fpu1'), board: 2 }, level),
  data: (r, level) => wired({ ...r, sticks: (r.sticks ?? 1) + 1 }, level),
  web: wired,
};

interface ShopOptions {
  seed: number;
  /** A PC that cannot run one type of work, or one that is built for a type. */
  weak?: boolean;
  fit?: Craft | null;
  economy?: Partial<EconomyConfig>;
}

function rigOf(level: number, { weak = false, fit = null }: ShopOptions): Rig {
  const full = must(RIGS[level], 'study rig');
  if (fit) {
    return FITTED[fit](full, level);
  }
  return weak ? weaken(full, level) : full;
}

/** A running shop at a level, on the network, with one of the study's PCs. */
export function shop(level: number, opts: ShopOptions): Game {
  const rig = rigOf(level, opts);
  const g = new Game({
    seed: opts.seed,
    preassembled: true,
    startLevel: level,
    economy: { levelGating: false, powerRatePerWh: 0.15, memoryFlipRate: 0, ...opts.economy },
  });
  g.money = 1e8;
  g.powerButton();
  build(g, rig);
  const on = g.powerButton();
  if (!on.ok) {
    throw new Error(on.reason);
  }
  return g;
}

/** Buys a part and fits it. */
function put(g: Game, id: string, slot?: string): void {
  const b = g.purchase(id);
  const r = b.ok && b.invId !== '' ? g.install(b.invId, slot) : b;
  if (!r.ok) {
    throw new Error(`${id}: ${r.reason}`);
  }
}

function build(g: Game, rig: Rig): void {
  for (const id of [`case${rig.board}`, `board${rig.board}`, ...rig.parts.slice(0, 3)]) {
    put(g, id);
  }
  if (rig.parts.includes('cooler2')) {
    put(g, 'rad1', 'rad-top');
  }
  for (const s of fanSlots(g.board).filter((x) => !g.board.devices.some((d) => d.slot === x.id))) {
    const fan = specList.find((f) => f.kind === 'fan' && f.size === s.size);
    if (fan) {
      put(g, fan.id, s.id);
    }
  }
  g.uninstall(
    must(
      g.board.devices.find((d) => d.spec === 'ram0'),
      'starter RAM',
    ).id,
  );
  for (let i = 0; i < (rig.sticks ?? 1); i++) {
    put(g, rig.ram);
  }
  for (const id of [...rig.parts.slice(3), `router${rig.router}`, `isp${rig.isp}`]) {
    put(g, id);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  const card = g.board.devices.find((d) => d.spec === 'nic1');
  if (card) {
    g.connectCable('lan', card.id);
  } else {
    g.connectCable('lan');
  }
}

/** Runs the game for some minutes at a level that stands still, and calls `each` once a minute. */
export function run(g: Game, minutes: number, each?: (minute: number) => void): void {
  const base = must(LEVELS[g.level - 1], 'level').threshold;
  for (let i = 0; i < minutes * MINUTE; i++) {
    g.advanceBaseTick();
    g.clientBase = base;
    if (i % MINUTE === 0) {
      each?.(i / MINUTE);
    }
  }
}

/** What a player does at each minute. */
export type Player = (g: Game) => () => void;

/** Never opens the laptop. */
export const ignorer: Player = () => () => {
  /* does nothing */
};

const marketOf = (g: Game): MarketSnap => must(g.businessSnap()?.market, 'an open market');

/** Keeps a campaign running for a type. */
function keepPromoting(g: Game, order: { type: ClientType; budget: number; length: number }): void {
  if (!marketOf(g).campaigns.some((c) => c.type === order.type && !c.over)) {
    g.promote(order);
  }
}

/** Keeps a modest campaign for one type at the normal price. */
export const campaigner =
  (type: Craft): Player =>
  (g) =>
  () => {
    keepPromoting(g, { type, budget: 1, length: 2 });
  };

/** The same campaign, and a premium price for the type while the laptop shows that it keeps most of the requests. */
export const specialist =
  (type: Craft): Player =>
  (g) =>
  () => {
    const [, normal = 0, premium = 0] = must(
      marketOf(g).types.find((t) => t.id === type),
      type,
    ).atPrice;
    g.setPrice(type, premium > 0.8 * normal ? 'premium' : 'normal');
    keepPromoting(g, { type, budget: 1, length: 2 });
  };

/** Asks a premium of everybody, and does nothing else. */
export const greedy: Player = (g) => () => {
  for (const t of marketOf(g).types) {
    g.setPrice(t.id, 'premium');
  }
};

/** Keeps two campaigns' worth of money on work the PC cannot do. */
export const blunderer: Player = (g) => () => {
  keepPromoting(g, { type: weakType(g.level), budget: 2, length: 1 });
};
