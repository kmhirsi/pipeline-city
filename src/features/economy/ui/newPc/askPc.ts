// The parts of a PC of the player's: the page has those of the machine in view only, so the sim tells them (`readMachine`).
import * as simLink from '@/app/simLink';
import type { BuildLayout } from '@/features/board/sim/buildspecs';
import * as builds from '@/features/board/sim/buildspecs';
import type { FromSim } from '@/worker/protocol';

/** The PC that was asked for: the last press wins. */
let asked: number | null = null;

export const askNoPc = (): void => {
  asked = null;
};

export function askPc(id: number, show: (layout: BuildLayout) => void): void {
  const { worker } = simLink.link,
    hear = ({ data }: MessageEvent<FromSim>): void => {
      if (data.type !== 'machine' || data.machine !== id) {
        return;
      }
      worker?.removeEventListener('message', hear);
      if (asked === id) {
        const { caseTier, boardTier, devices, os } = data.snapshot;
        show(builds.layoutOf({ caseTier, boardTier, devices, os: os?.tier ?? 0 }));
      }
    };
  asked = id;
  worker?.addEventListener('message', hear);
  simLink.send({ type: 'readMachine', machine: id });
}
