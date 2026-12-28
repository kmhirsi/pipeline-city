// The first group of Parts: the PCs and the racks that stand nowhere in the room. They wait here with all that is in them until the player puts them somewhere: drag
// one out, or press "Place it" (docs/ROOM_PLACES.md "In the hand").
import type { JSX } from 'preact';
import { takeInHand } from '@/app/placeHand';
import { beginPlaceDrag } from '@/core/ui/worldDrag';
import { PartArt } from '../PartArt';
import { ShelfGroup } from './ShelfGroup';
import { waiting } from './waiting';
import type * as wait from './waiting';

function WaitTile({ of }: { of: wait.Waiting }): JSX.Element {
  const { key, thing, name, art, holds } = of,
    place = (): void => {
      takeInHand(thing);
    };
  return (
    <div
      class="tile whole"
      data-whole={key}
      title={`${name} waits here ${holds}. Drag it into the room, or press Place it.`}
      onPointerDown={(e) => {
        if (e.button === 0) {
          beginPlaceDrag(thing, e);
        }
      }}
    >
      <div class="tart">
        <PartArt id={art} size={88} />
      </div>
      <span class="tname">{name}</span>
      <span class="tmeta">{holds}</span>
      <span class="tacts">
        <button
          type="button"
          class="tfit primary"
          data-cue="ui_click"
          aria-label={`Place ${name} in the room`}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={place}
        >
          Place it
        </button>
      </span>
    </div>
  );
}

export function WholeMachines(): JSX.Element | null {
  return waiting.value.length === 0 ? null : (
    <ShelfGroup icon="pc" name="To put in the room">
      {waiting.value.map((w) => (
        <WaitTile key={w.key} of={w} />
      ))}
    </ShelfGroup>
  );
}
