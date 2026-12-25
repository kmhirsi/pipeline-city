// What a machine tells the live dies (`Chips3D`) as it is built. A machine built beside the one that stands (`world/shellbuild.ts`) tells a
// `ChipQueue` instead: the dies run on the old machine until the new one takes its place, and hear it all then.
import type { Chips3D } from './chips3d';

/** What a machine's build and patch call. */
export type ChipSink = Pick<Chips3D, 'setScene' | 'patchScene' | 'setRouter' | 'face' | 'traces'>;

export class ChipQueue implements ChipSink {
  private readonly calls: ((to: ChipSink) => void)[] = [];

  setScene(...a: Parameters<ChipSink['setScene']>): void {
    this.calls.push((to) => {
      to.setScene(...a);
    });
  }

  patchScene(...a: Parameters<ChipSink['patchScene']>): void {
    this.calls.push((to) => {
      to.patchScene(...a);
    });
  }

  setRouter(...a: Parameters<ChipSink['setRouter']>): void {
    this.calls.push((to) => {
      to.setRouter(...a);
    });
  }

  face(...a: Parameters<ChipSink['face']>): void {
    this.calls.push((to) => {
      to.face(...a);
    });
  }

  traces(...a: Parameters<ChipSink['traces']>): void {
    this.calls.push((to) => {
      to.traces(...a);
    });
  }

  /** The dies hear all of it now, in order. */
  play(to: ChipSink): void {
    for (const call of this.calls.splice(0)) {
      call(to);
    }
  }
}
