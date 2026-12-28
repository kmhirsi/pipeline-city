// What Build my PC's stage offers and asks outside the stage itself: the bin, a part's motion, a kept snapshot, a kept part shown again.
import { ALL_PC_BOARDS, PC_CASES, formOf, specsOfKind } from '@/features/board/sim/specs';
import { ISP_SPECS, ROUTER_SPECS } from '@/features/network/sim';
import { OS_SPECS } from '@/features/os/sim';
import type { Snapshot } from '@/worker/protocol';
import type { Game } from '@/worker/game/game';
import type { BinPart, Held } from './types';

// (a part's motion by its slot is the game's too: `partmotion.ts`)
export { motionOf } from '../partmotion';

/** A game's snapshot, kept until the game changes (PERF19): `game.snapshot()` builds the inventory and copies the board through JSON, about 8 % of
 *  an idle phone frame when each frame asked for it. Call `drop` after every change to the game; another game object starts over by itself. */
export class SnapCache {
  private game: Game | null = null;
  private snap: Snapshot | null = null;
  of(game: Game): Snapshot {
    if (game !== this.game || !this.snap) {
      this.game = game;
      this.snap = game.snapshot();
    }
    return this.snap;
  }
  /** (the game goes too: a closed stage keeps no game through its cache) */
  drop(): void {
    this.snap = null;
    this.game = null;
  }
}

/** The bin: every case, board and part kind that has a 3D model in the machine. */
export function binParts(): BinPart[] {
  const out: BinPart[] = PC_CASES.map((c) => ({ id: `case${c.tier}`, name: c.name, kind: 'case', tier: c.tier }));
  for (const b of ALL_PC_BOARDS) {
    out.push({ id: `board${b.tier}`, name: `${b.name} board`, kind: 'board', tier: formOf(b.tier) });
  }
  for (const k of [
    'cpu',
    'cooler',
    'radiator',
    'fan',
    'ram',
    'vrm-sink',
    'ram-sink',
    'storage',
    'gpu',
    'npu',
    'nic',
    'tpm',
    'helper',
    'psu',
  ] as const) {
    for (const s of specsOfKind(k)) {
      out.push({ id: s.id, name: s.name, kind: k, tier: s.tier });
    }
  }
  // (the network: an OS goes on a drive, a router stands by the wall, a plan comes in by the wall jack; an OS the game lists as later is not for sale)
  for (const s of OS_SPECS) {
    if (s.later !== true) {
      out.push({ id: s.id, name: s.name, kind: 'os', tier: s.tier });
    }
  }
  for (const s of ROUTER_SPECS) {
    out.push({ id: s.id, name: s.name, kind: 'router', tier: s.tier });
  }
  for (const s of ISP_SPECS) {
    out.push({ id: s.id, name: s.name, kind: 'isp', tier: s.tier });
  }
  return out;
}

/** A held part goes back under the id the game gave it, at its place, shown. */
export function refit(kept: Held, id: string): void {
  kept.obj.traverse((o) => {
    const i: unknown = o.userData['id'];
    if (typeof i === 'string' && (i === kept.id || i.startsWith(`${kept.id}.`))) {
      o.userData['id'] = id + i.slice(kept.id.length);
    }
  });
  kept.obj.position.copy(kept.p);
  kept.obj.rotation.z = kept.z;
  kept.obj.rotation.y = kept.y;
  kept.obj.visible = true;
}
