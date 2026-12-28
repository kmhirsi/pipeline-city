// Another place for the machine in view, in the foot of the Machine drawer: a PC goes in the hand, a server takes its whole rack along.
import type { JSX } from 'preact';
import { inView, machinesView } from '@/app/machinesView';
import type * as choices from '@/app/placeChoices';
import { takeInHand } from '@/app/placeHand';
import { siteView } from '@/app/siteView';
import { lastError } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';

/** The thing to move, and its word on the button; null: the only thing of the room, so there is nothing to arrange yet. */
function thingInView(): { thing: choices.Thing; word: string } | null {
  const { machines } = machinesView.value,
    m = machines.find((x) => x.id === inView.value),
    racks = siteView.value?.racks.length ?? 0;
  if (!m || (machines.length === 1 && racks === 0)) {
    return null;
  }
  return m.rack ? { thing: { rack: m.rack.id }, word: 'Move rack' } : { thing: { machine: m.id }, word: 'Move' };
}

/** `before` runs first: on a phone the drawer would lie over the room. */
export function MoveFootButton({ before }: { before: () => void }): JSX.Element | null {
  const own = thingInView();
  return (
    own && (
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        title="To another place in the room, or back to Parts. It must be off."
        onClick={() => {
          const why = takeInHand(own.thing);
          if (why === null) {
            before();
          } else {
            lastError.value = `To move it, ${why}`;
          }
        }}
      >
        <Icon name="move" size={15} />
        {own.word}
      </button>
    )
  );
}
