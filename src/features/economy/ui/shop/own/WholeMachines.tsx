// The first group of Parts: the PCs that stand nowhere in the room. They wait here with all their parts until they get a place again (docs/ROOM_PLACES.md).
import type { JSX } from 'preact';
import { SECOND_PC } from '../../../sim/machineOffers';
import { PartArt } from '../PartArt';
import { ShelfGroup } from './ShelfGroup';
import { waiting } from './waiting';

export function WholeMachines(): JSX.Element | null {
  return waiting.value.length === 0 ? null : (
    <ShelfGroup icon="pc" name="Whole machines">
      {waiting.value.map((m) => (
        <div key={m.id} class="tile still" data-machine={m.id} title={`${m.name} waits here with all its parts`}>
          <div class="tart">
            <PartArt id={SECOND_PC.id} size={88} />
          </div>
          <span class="tname">{m.name}</span>
          <span class="tmeta">no place in the room</span>
        </div>
      ))}
    </ShelfGroup>
  );
}
