// One line by a button that sells a machine: the breakers have no power left for it (`site/sim/sparePower.ts`). It can be bought all the same.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';

/** `id`: `copy` for one more like the machine in view, else the offer in the shop. */
export function PowerShort({ id }: { id: string }): JSX.Element | null {
  const short = snapshot.value?.site.power.short?.[id];
  return short === undefined ? null : (
    <p class="power-short">
      <Icon name="warn" size={14} />
      <span>
        No power left for it: with all at work, the {short.circuit.toLowerCase()} has {Math.round(short.freeW)} W free.
      </span>
    </p>
  );
}
