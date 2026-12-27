// Shared rigs of the business tests, and the players of the balance study (not a test file).

import { must } from '@/core/sim/must';
import { fanSlots, specList } from '../../board/sim';
import type { EconomyConfig } from '../../economy/sim/economy';
import { LEVELS } from '../../economy/sim/levels';
import { Game } from '@/worker/game/game';
import { MINUTE } from './config';
import { forecast } from './forecast';
import type { MarketSnap, TypeSnap } from './snapTypes';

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
export const weakType = (level: number): 'data' | 'secure' => (level < 9 ? 'data' : 'secure');
const weaken = (r: Rig, level: number): Rig =>
  weakType(level) === 'data' ? { ...r, ram: 'ram1' } : { ...r, parts: r.parts.filter((p) => p !== 'tpm1') };

/** A running shop at a level, on the network, with the study's PC. */
export function shop(level: number, opts: { seed: number; weak?: boolean; economy?: Partial<EconomyConfig> }): Game {
  const full = must(RIGS[level], 'study rig');
  const rig = opts.weak === true ? weaken(full, level) : full;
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
  g.connectCable('lan');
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

/** What a minute of the PC earns on a type of work. */
const perPcMinute = (t: TypeSnap): number => (t.pay ?? 0) / (t.jobMinutes ?? Infinity);

/** What a budget should bring a minute: the pay of the requests the PC has time for, and what the others earn more than the work they replace. */
function worth(m: MarketSnap, busy: number, pick: { type: TypeSnap; budget: number; usual: number }): number {
  const { type, budget, usual } = pick;
  const f = forecast(m, busy, { type, budget, length: 1 });
  // (work that already keeps the PC busy by itself replaces nothing)
  const free = Math.max(0, 1 - type.requests * (type.jobMinutes ?? 0));
  const taken = Math.min(free, (f.adds - f.served) * (type.jobMinutes ?? 0));
  const replaced = taken * Math.max(0, perPcMinute(type) - usual);
  return f.served * (type.pay ?? 0) + replaced - f.budget;
}

/** The campaign that should bring the most now, if any brings more than it costs. */
function bestCampaign(m: MarketSnap, busy: number, types: TypeSnap[]): { type: TypeSnap; budget: number } | undefined {
  const minutes = types.reduce((n, t) => n + t.requests * (t.jobMinutes ?? 0), 0);
  const usual = types.reduce((n, t) => n + t.requests * (t.pay ?? 0), 0) / Math.max(1e-9, minutes);
  return types
    .flatMap((type) => m.budgets.map((_, budget) => ({ type, budget, value: worth(m, busy, { type, budget, usual }) })))
    .filter((x) => x.value > 0)
    .toSorted((x, y) => y.value - x.value)[0];
}

/** A player who looks at the laptop every few minutes: a busy PC and a promoted type charge more, and one campaign (two while the PC has much time left) goes where it should bring the most. */
export function specialist(g: Game): (minute: number) => void {
  return (minute) => {
    const view = g.businessSnap();
    if (minute % 5 !== 0 || !view?.market) {
      return;
    }
    const { market } = view;
    const { busy } = view.accounts;
    const good = market.types.filter((t) => t.here && t.can > 0.99);
    const running = market.campaigns.filter((c) => !c.over).map((c) => c.type);
    for (const t of good) {
      const dear = running.includes(t.id) || busy > (t.price === 'premium' ? 0.4 : 0.55);
      g.setPrice(t.id, dear ? 'premium' : 'normal');
    }
    const best = bestCampaign(
      market,
      busy,
      good.filter((t) => !running.includes(t.id)),
    );
    if (best && running.length < (busy < 0.7 ? 2 : 1)) {
      g.promote({ type: best.type.id, budget: best.budget, length: 1 });
    }
  };
}

/** A player who keeps two campaigns' worth of money on work the PC cannot do. */
export function blunderer(g: Game): () => void {
  return () => {
    const type = weakType(g.level);
    if (g.businessSnap()?.market?.campaigns.some((c) => c.type === type && !c.over) === false) {
      g.promote({ type, budget: 2, length: 1 });
    }
  };
}
