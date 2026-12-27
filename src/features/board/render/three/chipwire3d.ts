// How the live views answer each other (chips3d.ts): a core's access, a frame leaving a card, the words on a card's buses.
import type { DieView } from '@/features/cpu/render/die/diemulti';
import type { GpuView } from '@/features/gpu/render/gpuview';
import type { NpuCardView } from '@/features/npu/render/npuview';
import type { NicView } from '@/features/network/render/nic/nicview';
import { npuAccess, routeOnDie } from '../wiring/busmap';
import type { NicTraceView } from './nictrace';
import { busesOf } from './accelbus';

export interface Views {
  /** The processors' dies: one, or a server's two. */
  dies: readonly DieView[];
  gpu: GpuView;
  npu: NpuCardView;
  nic: NicView;
  nicTrace: NicTraceView;
}

/** Join the views; `clock` gives the chips' time (ms). */
export function wireViews({ dies, gpu, npu, nic, nicTrace }: Views, clock: () => number): void {
  // a core's access shows on the die where it leaves, and in an AI card's window the word lands in its memory or its registers (the 2D's `Live`)
  for (const die of dies) {
    die.onMemory = (e) => {
      const write = e.kind === 'store',
        hit = routeOnDie(die, { addr: e.addr, write }, clock()),
        at = hit?.kind === 'card' ? npuAccess(e.addr) : null;
      if (!hit) {
        // (far memory: the controller of the die whose sticks hold it answers)
        for (const other of dies.filter((d) => d !== die && d.planned)) {
          other.touchUnit('mc', clock(), { write, addr: e.addr });
        }
      }
      if (at) {
        npu.touch(at.slot, write, at.off);
      } else if (hit?.kind === 'card') {
        // (a graphics card's or a network card's registers: over the slot's own lines, no further)
        nicTrace.trip(hit.slot, new Map([['host', write ? 1 : -1]]));
      }
    };
  }
  // a frame leaves a card's way: its copper lights first, and the die's packets wait for it (nictrace.ts)
  nic.onLaunch = (opts) => nicTrace.launch(opts.slot, opts);
  // a graphics card's or an AI card's buses: the receive lines and the memory bus light with the words the die's view sends (accelbus.ts)
  const traffic = (slot: string, hops: Parameters<typeof busesOf>[0]): void => {
    nicTrace.trip(slot, busesOf(hops));
  };
  gpu.onTraffic = traffic;
  npu.onTraffic = traffic;
}
