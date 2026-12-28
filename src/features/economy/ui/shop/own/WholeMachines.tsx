// The first group of Parts: the PCs and the racks that stand nowhere in the room. They wait here with all that is in them until the player puts them somewhere: drag
// one out, or press "Place it" (docs/ROOM_PLACES.md "In the hand").
import type { JSX } from 'preact';
import { takeInHand } from '@/app/placeHand';
import { beginPlaceDrag } from '@/core/ui/worldDrag';
import { askSell } from '../../whole/sellState';
import { PartArt } from '../PartArt';
import { ShelfGroup } from './ShelfGroup';
import { waiting } from './waiting';
import type * as wait from './waiting';

/** A button on the tile: a press on it starts no drag. */
const Act = ({ word, label, cls, go }: { word: string; label: string; cls: string; go: () => void }): JSX.Element => (
  <button
    type="button"
    class={`tfit ${cls}`}
    data-cue="ui_click"
    aria-label={label}
    onPointerDown={(e) => {
      e.stopPropagation();
    }}
    onClick={go}
  >
    {word}
  </button>
);

function WaitTile({ of }: { of: wait.Waiting }): JSX.Element {
  const { key, thing, name, art, holds } = of;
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
        <Act
          word="Place it"
          label={`Place ${name} in the room`}
          cls="primary"
          go={() => {
            takeInHand(thing);
          }}
        />
        <Act
          word="Sell"
          label={`Sell ${name}`}
          cls=""
          go={() => {
            askSell(thing);
          }}
        />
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
