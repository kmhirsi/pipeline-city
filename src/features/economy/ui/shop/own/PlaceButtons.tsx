// On the card of a part of Parts: each place of the machine that takes it, with what is in it. A press puts the part there, as a drag does.
import type { JSX } from 'preact';
import { installOrAsk } from '@/features/os/ui/setup/fitOrAsk';
import type { InventorySnap, Snapshot } from '@/worker/game/game';
import { shortName } from '../pickerText';

export function PlaceButtons({ s, item }: { s: Snapshot; item: InventorySnap }): JSX.Element | null {
  const at = new Set([...item.freeSlots, ...item.swapSlots]),
    places = s.slots.filter((x) => at.has(x.id));
  // (with one place the press on Fit does the same)
  if (!item.installable || places.length < 2) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="own-places" role="group" aria-label="Fit it in">
      <p class="mute">Put one in place</p>
      {places.map((x, i) => {
        const there = s.devices.find((d) => d.slot === x.id);
        return (
          <button
            type="button"
            key={x.id}
            data-cue="ui_confirm"
            title={`Place ${i + 1}: ${there ? `it takes the place of ${there.name}` : 'free'}`}
            onClick={() => {
              installOrAsk(item.id, x.id);
            }}
          >
            <b>{i + 1}</b> <span>{there ? shortName(there.name) : 'free'}</span>
          </button>
        );
      })}
    </div>
  );
}
