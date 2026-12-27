// A maker that comes to the shop is introduced once, by a card after the level-up that brings its first part (`MakerArrives.tsx`). One card at a time.
import { effect, signal } from '@preact/signals';
import { snapshot } from '@/app/store';
import type { BrandId } from '@/core/render/brands';
import { setHold } from '@/core/ui/state';
import { getSpec } from '@/features/board/sim/specs';
import { LEVELS } from '../../../sim/levels';

export interface Newcomer {
  maker: BrandId;
  /** Its first part. */
  part: string;
}

/** The first part of each maker that stands against the standard line, in the order of the levels. */
const FIRST: readonly Newcomer[] = LEVELS.flatMap((l) => l.unlocks)
  .flatMap((part) => {
    const maker = getSpec(part)?.maker;
    return maker === undefined ? [] : [{ maker, part }];
  })
  .filter((x, i, all) => all.findIndex((y) => y.maker === x.maker) === i);

/** The makers whose first part is among these. */
export const newcomers = (unlocked: readonly string[]): Newcomer[] => FIRST.filter((x) => unlocked.includes(x.part));

/** The ones that wait for their card: the first is on the screen. */
export const arriving = signal<readonly Newcomer[]>([]);

const show = (list: readonly Newcomer[]): void => {
  arriving.value = list;
  setHold('levelUp', list.length > 0);
};

export function introduce(unlocked: readonly string[]): void {
  const list = newcomers(unlocked);
  if (list.length > 0) {
    show(list);
  }
}
export function nextNewcomer(): void {
  show(arriving.value.slice(1));
}

// (the player leaves the game with a card open)
effect(() => {
  if (!snapshot.value) {
    arriving.value = [];
  }
});
