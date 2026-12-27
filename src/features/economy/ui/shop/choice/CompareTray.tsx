// The two parts that were marked, and the button that puts them side by side.
import type { JSX } from 'preact';
import { PartArt } from '../PartArt';
import { shortName } from '../pickerText';
import type { LadderStep } from '../pickerTypes';
import * as state from './state';

function Slot({ id, items }: { id: string | undefined; items: readonly LadderStep[] }): JSX.Element {
  return id === undefined ? (
    <span class="ch-slot empty">Mark one more part</span>
  ) : (
    <span class="ch-slot">
      <PartArt id={id} size={52} />
      <span>{shortName(items.find((x) => x.specId === id)?.name ?? id)}</span>
    </span>
  );
}

export function CompareTray({ items }: { items: readonly LadderStep[] }): JSX.Element | null {
  const [a, b] = state.marked.value;
  if (a === undefined) {
    return null;
  }
  return (
    <div class="ch-tray">
      <Slot id={a} items={items} />
      <em>against</em>
      <Slot id={b} items={items} />
      <button
        type="button"
        class="k-btn primary"
        disabled={b === undefined}
        onClick={() => {
          state.comparing.value = true;
        }}
      >
        Compare
      </button>
    </div>
  );
}
