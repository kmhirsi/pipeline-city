// Economy pay helpers: demand, reputation, payout, SLA factor, contract hold/loss, and POST time.
// Config lives in economyConfig.ts.

import * as boardSim from '../../board/sim';
import { cents } from '@/core/sim/usd';
import type { EconomyConfig, MixEntry } from './economyConfig';

interface HoldPayOpts {
  cfg: EconomyConfig;
  kib: number;
  hot: boolean;
  mirrored: boolean;
  levelPay?: number;
}

/** Dollars per tick for holding `kib` KiB for a client: more for a hot contract, a bonus for mirrored storage, scaled by the level (`levelPay`). */
export function holdPay({ cfg, kib, hot, mirrored, levelPay = 1 }: HoldPayOpts): number {
  const c = cfg.contracts;
  return kib * c.holdPerKiBTick * (hot ? c.hotMul : 1) * (mirrored ? 1 + c.mirrorBonus : 1) * levelPay;
}

/** Dollars a missed read costs. */
export function readFee(cfg: EconomyConfig, hot: boolean, levelPay = 1): number {
  return cents(cfg.contracts.readFee * (hot ? cfg.contracts.hotMul : 1) * levelPay);
}

interface LossPenaltyOpts {
  cfg: EconomyConfig;
  kib: number;
  levelPay?: number;
  breach?: boolean;
}

/** Dollars lost data costs (a breach pays `breachShare` of it). */
export function lossPenalty({ cfg, kib, levelPay = 1, breach = false }: LossPenaltyOpts): number {
  const c = cfg.contracts;
  return Math.round(kib * c.lossPenaltyPerKiB * levelPay * (breach ? c.breachShare : 1));
}

/**
 * POST time of the machine as built: `base + min(kiBCap, perKiB * RAM KiB) + perStick * sticks + init of every working
 * device`, capped at `max` (the Starter machine comes to 3), times the board's `postShare`. The override `coldBootTicks` wins when defined.
 */
export function postTicks(cfg: EconomyConfig, board: boardSim.Board): number {
  if (cfg.coldBootTicks !== undefined) {
    return cfg.coldBootTicks;
  }
  const c = cfg.coldBoot;
  let kib = 0;
  let sticks = 0;
  let init = 0;
  for (const d of board.devices) {
    if (d.burnt === true) {
      continue;
    }
    const s = boardSim.deviceSpec(d);
    if (s.kind === 'ram') {
      kib += s.sizeBytes / 1024;
      sticks++;
    }
    init += c.init[s.id] ?? c.init[s.kind] ?? 0;
  }
  const usual = Math.min(c.max, Math.round(c.base + Math.min(c.kiBCap, c.perKiB * kib) + c.perStick * sticks + init));
  return Math.ceil(usual * (boardSim.BOARD_TIERS[board.tier]?.postShare ?? 1));
}

export function reputation(cfg: EconomyConfig, avgTurnaround: number, target = cfg.targetTurnaround): number {
  return Math.min(cfg.repMax, Math.max(cfg.repMin, target / Math.max(1, avgTurnaround)));
}

/** Arrivals per tick: the base rate times the reputation. */
export function demandRate(cfg: EconomyConfig, rep: number): number {
  return cfg.baseDemandPerTick * rep;
}

/** Payout multiplier of a job kind in a test-override mix (1 if it is not in it). */
export function payMulFor(cfg: EconomyConfig, template: string, scale: number): number {
  return cfg.mix?.find((m) => m.template === template && (m.scale ?? 1) === scale)?.payMul ?? 1;
}

interface PayoutOpts {
  cfg: EconomyConfig;
  /** The time the job is paid for (`jobTicks`, times its class's multiplier): never the time it took on the player's PC. */
  ticks: number;
  turnaround: number;
  late: boolean;
  levelPay?: number;
}

/** The share a late job pays at this level: `lateSteps` at the levels right after the friends, `lateFactor` at all others, in the sandbox and with no friends. */
export function lateShare(cfg: EconomyConfig, level: number, sandbox: boolean): number {
  const step = sandbox || cfg.friendlyLevel === 0 ? 0 : level - cfg.friendlyLevel;
  return cfg.lateSteps[step - 1] ?? cfg.lateFactor;
}

/** The numbers with the late factor of the game's level, for `payout` and `slaFactor`. */
export const lateCfg = (g: { cfg: EconomyConfig; level: number; sandbox: boolean }): EconomyConfig => ({
  ...g.cfg,
  lateFactor: lateShare(g.cfg, g.level, g.sandbox),
});

/** A job's pay, to the cent: its time at the level's rate (`levelPay`, 1 = level 1), a little more when it is delivered fast, only the late factor of it when it is late. */
export function payout({ cfg, ticks, turnaround, late, levelPay = 1 }: PayoutOpts): number {
  const speed = Math.min(cfg.speedMax, Math.max(cfg.speedMin, cfg.targetTurnaround / Math.max(1, turnaround)));
  return cents(cfg.payPerTick * ticks * speed * (late ? cfg.lateFactor : 1) * levelPay);
}

interface SlaFactorOpts {
  cfg: EconomyConfig;
  turnaround: number;
  slaTicks: number;
  deadlineTicks: number;
}

/**
 * The pay factor of a job with a latency SLA (docs/NETWORK.md "Web jobs"): 1 when delivered within `slaTicks` of arrival,
 * falling in a straight line to `lateFactor` at the deadline and staying there after it. It replaces the late factor of
 * `payout` for such a job (pass `late = false` there), so the pay is continuous across the deadline.
 */
export function slaFactor({ cfg, turnaround, slaTicks, deadlineTicks }: SlaFactorOpts): number {
  if (turnaround <= slaTicks) {
    return 1;
  }
  if (turnaround >= deadlineTicks || deadlineTicks <= slaTicks) {
    return cfg.lateFactor;
  }
  return 1 - (1 - cfg.lateFactor) * ((turnaround - slaTicks) / (deadlineTicks - slaTicks));
}

interface PickTemplateOpts {
  mix: MixEntry[];
  ramBytes: number;
  r: number;
  tick?: number;
}

/** Pick a template from the test-override mix that the installed RAM allows. */
export function pickTemplate({ mix, ramBytes, r, tick = Infinity }: PickTemplateOpts): MixEntry {
  const ok = mix.filter((m) => m.minRamBytes <= ramBytes);
  const w = (m: MixEntry): number =>
    m.rampTicks !== undefined && m.rampTicks !== 0 ? m.weight * Math.min(1, tick / m.rampTicks) : m.weight;
  const total = ok.reduce((s, m) => s + w(m), 0);
  let x = r * total;
  for (const m of ok) {
    if (x < w(m)) {
      return m;
    }
    x -= w(m);
  }
  const last = ok.at(-1);
  if (last === undefined) {
    throw new Error('mix is empty');
  }
  return last;
}
