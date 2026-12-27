// Game feature: the parts of a server that wear out while it runs (the numbers are in serverWear.ts, docs in features/storage/STORAGE.md). Every export is a
// `Game` method (see game.ts).

import { deviceSpec, isServer } from '..';
import type * as boardSimTypes from '..';
import { GROUP_BLOCKS } from '@/features/storage/sim/disk';
import type * as diskTypes from '@/features/storage/sim/disk';
import type { Game } from '@/worker/game/game';
import { NOT_SANDBOX } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';
import * as wear from '../serverWear';

type Dev = boardSimTypes.InstalledDevice;

/** Makes the seed of the wear from the machine's own. */
const WEAR_SEED = 0x5e_57_ee_d1;

const nameOf = (d: Dev): string => `${wear.nounOf(d)} in ${wear.placeName(d.slot)}`;

/** The first good group from `from` on where no file has data, or -1: a drive that wears out loses its empty cells first, so the player can act in time. */
function idleGroup(disk: diskTypes.Disk, from: number): number {
  for (let k = 0; k < disk.groups; k++) {
    const g = (from + k) % disk.groups,
      first = g * GROUP_BLOCKS;
    if (Array.from({ length: GROUP_BLOCKS }, (_, i) => first + i).every((b) => disk.fs.isFree(b))) {
      return g;
    }
  }
  return -1;
}

/** One more tick of wear, with its signs. */
function wearOn(g: Game, d: Dev): void {
  const was = d.worn ?? 0,
    now = Math.min(1, was + 1 / wear.WARN_TICKS),
    { kind } = deviceSpec(d);
  d.worn = now;
  if (kind === 'ram') {
    g.eccCorrected += wear.errorsAt(now) - wear.errorsAt(was);
  }
  const step = Math.floor(now * wear.BAD_STEPS);
  if (kind === 'storage' && step > Math.floor(was * wear.BAD_STEPS) && step < wear.BAD_STEPS) {
    const disk = g.diskFor(d),
      bad = idleGroup(disk, Math.floor((disk.groups * step) / wear.BAD_STEPS));
    if (bad >= 0) {
      disk.failGroup(bad);
    }
  }
  if (now >= 1) {
    d.burnt = true;
    g.note('fault', `the ${nameOf(d)} wore out and is dead`);
  }
}

/** The parts that can be the next one. While a set of drives has no protection, no drive is: one trouble at a time. */
function candidates(g: Game): Dev[] {
  const bare = g.driveSets.some((s) => s.disk.state !== 'ok');
  return g.board.devices.filter(
    (d) => d.burnt !== true && wear.wearsOut(d) && !(bare && deviceSpec(d).kind === 'storage'),
  );
}

/** A server that runs: time wears its parts, one at a time. Returns why it starts again, when a dead part (a memory stick) takes the programs with it. */
export function careTick(this: Game): string | null {
  if (!isServer(this.board)) {
    return null;
  }
  const worn = this.board.devices.filter((d) => wear.isWorn(d) && d.burnt !== true);
  for (const d of worn) {
    wearOn(this, d);
  }
  if (worn.length === 0) {
    this.wear ??= wear.wearClock((this.seed ^ WEAR_SEED) >>> 0, !this.biz.machines.some((m) => m.wear));
    this.wear.left--;
    if (this.wear.left <= 0) {
      const next = wear.nextWorn(this.wear, candidates(this));
      this.wear = next.clock;
      if (next.part) {
        next.part.worn = 0;
        this.note('fault', `the ${nameOf(next.part)} starts to wear out: change it when you can`);
      }
    }
  }
  return worn.some((d) => d.burnt === true && deviceSpec(d).kind === 'ram') ? 'a memory stick died' : null;
}

/** Sandbox: `warn` puts a part of a server halfway to its end, `dead` ends it now, `ok` makes it good again. */
export function failPart(
  this: Game,
  deviceId: string,
  stage: 'warn' | 'dead' | 'ok',
): Result<{ stage: 'warn' | 'dead' | 'ok' }> {
  if (!this.sandbox) {
    return NOT_SANDBOX;
  }
  const d = this.board.devices.find((x) => x.id === deviceId);
  if (!d || !isServer(this.board) || !wear.wearsOut(d)) {
    return { ok: false, reason: 'only the drives, fans, supplies and memory of a server wear out' };
  }
  delete d.burnt;
  delete d.worn;
  if (stage !== 'ok') {
    d.worn = stage === 'warn' ? 0.5 : 1;
  }
  if (stage === 'dead' && !this.powered) {
    d.burnt = true; // (a server that runs ends it in its next tick, as time does)
  }
  this.drivesChanged();
  this.note('sandbox', `the ${nameOf(d)}: ${stage}`);
  return { ok: true, stage };
}
