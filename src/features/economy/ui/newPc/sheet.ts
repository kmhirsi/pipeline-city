// What the player does on the sheet of a new PC: where to start from, another part, the purchase. It starts from the best build that suits the money.
import { batch, computed, effect } from '@preact/signals';
import { newPc } from '@/app/commands';
import { machinesView } from '@/app/machinesView';
import { newPcOpen } from '@/core/ui/state';
import type { BuildLayout } from '@/features/board/sim/buildspecs';
import { handNext } from '../shop/own/waiting';
import { askNoPc, askPc } from './askPc';
import type { PcOption } from './pcRows';
import * as view from './sheetView';

function show(from: view.Preset | null, layout: BuildLayout): void {
  batch(() => {
    view.layout.value = layout;
    view.preset.value = from;
    view.openRow.value = null;
  });
}

export function choose(from: view.Preset): void {
  if (typeof from === 'number') {
    askPc(from, (layout) => {
      show(from, layout);
    });
    return;
  }
  askNoPc();
  show(from, view.shopBuilds.peek()[from]);
}

export const change = ({ layout }: PcOption): void => {
  if (layout) {
    askNoPc();
    show(null, layout);
  }
};

export const setByHand = (on: boolean): void => {
  view.wantsHand.value = on;
};

/** The PCs that the new one can be like. */
export const likes = computed(() => machinesView.value.machines.filter((m) => m.kind === 'pc'));

/** Buys what is on the sheet: it comes into the hand, and the player gives it its place. */
export function buyIt(): void {
  const from = view.preset.peek(),
    hand = view.byHand.peek();
  handNext();
  newPc(typeof from === 'number' && !hand ? { like: from } : { layout: view.layout.peek(), hand });
  newPcOpen.value = false;
}

// (each time the sheet opens it starts over)
effect(() => {
  if (newPcOpen.value) {
    queueMicrotask(() => {
      setByHand(false);
      choose('best');
    });
  }
});
