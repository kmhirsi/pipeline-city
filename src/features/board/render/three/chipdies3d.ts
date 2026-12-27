// The dies of a machine's processors (chips3d.ts): one on a PC, up to two in a server (features/cpu/SOCKETS.md). A face of the kind `die` says by its slot whose die
// it shows; each has its own view, its own zoom and its own fade.
import type { Snapshot } from '@/worker/protocol';
import { must } from '@/core/render/must';
import { shown } from '@/core/render/three/artlod';
import { DieView } from '@/features/cpu/render/die/diemulti';
import type { CpuSpec } from '@/features/board/sim/specs';
import { DIE_PLAN } from '../layout/layout';
import type { Face } from './chipface3d';
import { placeOf } from './chipscene3d';
import { dieSight } from './chipsight3d';
import type * as viewTypes from './chipview3d';

export class ChipDies {
  /** By the place of the processor's socket. */
  readonly views: readonly DieView[] = [new DieView(true), new DieView(true)];
  private readonly alphas = [0, 0];

  /** `specs`: the processors that run, by place (`planViews` keeps it). */
  constructor(private readonly specs: () => ReadonlyMap<number, CpuSpec>) {}

  private view(f: Pick<Face, 'slot'>): DieView {
    return must(this.views[placeOf(f.slot)], 'the die of a socket');
  }

  rootOf(f: Pick<Face, 'slot'>): DieView['root'] {
    return this.view(f).root;
  }

  /** How much of a face shows: the lid's fade. */
  alphaOf(f: Pick<Face, 'slot'>): number {
    return this.alphas[placeOf(f.slot)] ?? 0;
  }

  /** A snapshot: each processor's die replays its own cores. */
  update(s: Snapshot | null, now: number): void {
    for (const at of this.specs().keys()) {
      this.views[at]?.update(s, false, now);
    }
  }

  /** The dies' zoom, and their tiles' and washes' by the view, as board.ts gives them, read in each die's own frame (its face's parent is drawn at `CPU_S` of it). */
  frame(eye: viewTypes.Eye, faces: readonly Face[], { t, paused }: { t: number; paused: boolean }): void {
    this.alphas.fill(0);
    for (const f of faces) {
      const at = placeOf(f.slot);
      if (f.kind === 'die' && this.specs().has(at)) {
        this.look(eye, f, { t, paused });
      }
    }
  }

  private look(eye: viewTypes.Eye, f: Face, { t, paused }: { t: number; paused: boolean }): void {
    const die = this.view(f),
      { zoom, seen, view, alpha } = dieSight(eye, f, DIE_PLAN);
    this.alphas[placeOf(f.slot)] = alpha;
    die.setZoom(zoom, seen, view);
    die.frame(t, paused, alpha > 0.01 && shown(f.parent));
  }

  clear(): void {
    for (const die of this.views) {
      die.clear();
    }
  }
}
