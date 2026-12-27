// The one part that holds the machine back now, or none. Pure.
//
// Every part has a claim on the time: the share of it that the running program lost to that part (`PerfReading.strain`). The memory claims the cycles lost to
// cache misses that RAM answered; a drive or a card claims the time it worked while no other program could run; the processor claims what is left of a
// program's time. With no program to run, the network claims the time in which a transfer fills the line, for the piece that the sim's `binding` names.

import { fmtMbit } from '@/features/network/ui/fmt';
import { uploadLimiter } from '@/features/network/ui/netlimiter';
import { percent } from '@/core/ui/logicFormat';
import type { Snapshot } from '@/worker/game/game';
import { alone } from './machine';
import type { PerfReading } from './types';

export interface Bottleneck {
  /** The reading's id, the device id of an AI card (it has no reading), or `router` / `isp`: the network can be held back outside the PC. */
  id: string;
  /** One line in plain English. */
  reason: string;
}

/** A claim on the time now; `why` words it for the share of the time (percent) it has had lately. */
interface Claim {
  id: string;
  share: number;
  why: (pct: number) => string;
}

/** Seconds of game time over which a claim is averaged, and the most one snapshot adds (at 64x a snapshot covers six seconds: the answer would flicker). */
const SETTLE = 6;
const MAX_STEP = 2;
/** The share of the time that makes a bottleneck, the share that keeps it one, and how far ahead another part must be to take over. */
const ENTER = 0.5;
const KEEP = 0.35;
const LEAD = 0.15;
/** The share of its limit at which a line is full: losses and resends keep it from 100%. */
const LINE_FULL = 0.8;

const detail = (r: PerfReading | undefined, key: string): string => r?.details.find((m) => m.key === key)?.text ?? '';

const ofKind = (readings: readonly PerfReading[], kind: PerfReading['kind']): PerfReading[] =>
  readings.filter((r) => r.kind === kind);

/** An AI card at work while the program waits for it. */
const aiClaims = (s: Snapshot): Claim[] =>
  (s.npus ?? []).map((n) => ({
    id: s.devices.find((d) => d.slot === n.slot)?.id ?? n.slot,
    share: n.busy && alone(s) ? 1 : 0,
    why: (pct) => `The program runs on the AI card ${pct}% of the time; the processor waits for it.`,
  }));

function ramClaim(r: PerfReading): Claim {
  const conflicts = (r.details.find((m) => m.key === 'rowConflicts')?.value ?? 0) >= 40;
  const rows = conflicts ? ', and many reads must open another row' : '';
  return { id: r.id, share: r.strain, why: (pct) => `The processor waits for memory ${pct}% of the time${rows}.` };
}

function partClaims(readings: readonly PerfReading[], s: Snapshot): Claim[] {
  return [
    ...ofKind(readings, 'ram').map((r) => ramClaim(r)),
    ...ofKind(readings, 'storage').map((r) => ({
      id: r.id,
      share: r.strain,
      why: (pct: number) => `The machine waits for this drive ${pct}% of the time.`,
    })),
    ...ofKind(readings, 'gpu').map((r) => ({
      id: r.id,
      share: r.strain,
      why: (pct: number) => `The program runs on the graphics card ${pct}% of the time; the processor waits for it.`,
    })),
    ...ofKind(readings, 'helper').map((r) => ({
      id: r.id,
      share: r.strain,
      why: (pct: number) => `The processor waits for the maths chip ${pct}% of the time.`,
    })),
    ...aiClaims(s),
  ];
}

/** The processor has the rest of a running program's time. */
function cpuClaims(readings: readonly PerfReading[], others: readonly Claim[]): Claim[] {
  const waits = others.reduce((n, c) => n + c.share, 0);
  return ofKind(readings, 'cpu').map((r) => ({
    id: r.id,
    share: Math.max(0, r.strain - waits),
    why: (pct) => `The program keeps the processor busy ${pct}% of the time (stalled ${detail(r, 'stalled')}).`,
  }));
}

/** The piece that limits the way of the traffic, as an id, and what it is called. */
function linePiece(s: Snapshot, up: boolean): { id: string; name: string } | null {
  const pieces = {
    port: { id: s.net.port.deviceId ?? 'lan', name: 'network port' },
    uplink: { id: 'router', name: "uplink of the rack's switch" },
    router: { id: 'router', name: 'router' },
    isp: { id: 'isp', name: 'internet plan' },
    disk: { id: s.os?.deviceId ?? 'disk', name: 'OS drive' },
  };
  const limiter = up ? uploadLimiter(s)?.id : s.net.bandwidth.binding;
  return limiter ? pieces[limiter] : null;
}

/** The network holds the machine back only while the OS has no program to run and a transfer fills the line. */
function netClaims(readings: readonly PerfReading[], s: Snapshot): Claim[] {
  const r = ofKind(readings, 'nic').find((x) => x.state === 'active');
  if (!r || s.phase !== 'idle-os' || s.net.transfers.length === 0 || (r.main.share ?? 0) < LINE_FULL) {
    return [];
  }
  const up = r.main.key === 'up';
  const piece = linePiece(s, up);
  const way = up ? 'uploads' : 'downloads';
  const speed = `${fmtMbit(r.main.limit ?? 0)}/s`;
  return piece
    ? [
        {
          id: piece.id,
          share: 1,
          why: () => `The machine waits for ${way}, and the ${piece.name} limits them to ${speed}.`,
        },
      ]
    : [];
}

function claimsOf(readings: readonly PerfReading[], s: Snapshot): Claim[] {
  const parts = partClaims(readings, s);
  return [...parts, ...cpuClaims(readings, parts), ...netClaims(readings, s)];
}

/**
 * Names the bottleneck. It averages each part's claim over some seconds of game time, needs half of the time to name a part, and keeps the part until it is well
 * below that or another one is clearly ahead: the answer does not flicker, and a machine with no clear bottleneck gets null.
 */
export class BottleneckWatch {
  private readonly level = new Map<string, number>();
  private readonly reason = new Map<string, string>();
  private held: string | null = null;
  private tick: number | null = null;

  /** `readings`: what `PerfMeter.feed` gave for this snapshot. Call it once for each snapshot; a paused game keeps its answer. */
  update(readings: readonly PerfReading[], s: Snapshot): Bottleneck | null {
    if (!s.powered || this.tick === null || s.baseTick < this.tick) {
      this.reset();
      this.tick = s.baseTick;
      return null;
    }
    const step = Math.min(MAX_STEP, s.baseTick - this.tick);
    this.tick = s.baseTick;
    if (step > 0) {
      this.settle(claimsOf(readings, s), 1 - Math.exp(-step / SETTLE));
      this.held = this.pick();
    }
    return this.answer();
  }

  reset(): void {
    this.level.clear();
    this.reason.clear();
    this.held = null;
    this.tick = null;
  }

  /** Move every level towards the claim now (none is a claim of 0). The words stay those of the last snapshot in which the part had a claim. */
  private settle(claims: readonly Claim[], pull: number): void {
    const now = new Map(claims.map((c) => [c.id, c.share]));
    for (const id of new Set([...this.level.keys(), ...now.keys()])) {
      const was = this.level.get(id) ?? 0;
      this.level.set(id, was + ((now.get(id) ?? 0) - was) * pull);
    }
    for (const c of claims.filter((x) => x.share > 0)) {
      const level = this.level.get(c.id) ?? 0;
      this.reason.set(c.id, c.why(percent(level)));
    }
  }

  private pick(): string | null {
    let top: string | null = null,
      best = 0;
    for (const [id, level] of this.level) {
      if (level > best) {
        top = id;
        best = level;
      }
    }
    const kept = this.held === null ? 0 : (this.level.get(this.held) ?? 0);
    if (kept >= KEEP && best < kept + LEAD) {
      return this.held;
    }
    return best >= ENTER ? top : null;
  }

  private answer(): Bottleneck | null {
    const reason = this.held === null ? undefined : this.reason.get(this.held);
    return this.held === null || reason === undefined ? null : { id: this.held, reason };
  }
}
