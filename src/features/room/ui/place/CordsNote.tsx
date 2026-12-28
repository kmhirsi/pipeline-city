// A PC that has just come to a place has its cords to the room out: one press puts them all in (docs/ROOM_PLACES.md "In the hand").
import type { JSX } from 'preact';
import { plugRoom } from '@/app/commands';
import { inView, nameInView } from '@/app/machinesView';
import { cordsOut } from '@/app/placeHand';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { ROOM_CORDS } from '@/worker/game/site/places';

/** How many of its cords to the room are out and can go in: none while it has no power supply (it is not built yet). */
function loose(): number {
  const cords = (snapshot.value?.cables ?? []).filter((c) => ROOM_CORDS.includes(c.id)),
    mains = cords.find((c) => c.id === 'pcmains');
  return mains === undefined || (mains.blocked ?? '') !== ''
    ? 0
    : cords.filter((c) => !c.connected && (c.blocked ?? '') === '').length;
}

export function CordsNote(): JSX.Element | null {
  const n = cordsOut.value === inView.value ? loose() : 0;
  if (n === 0) {
    return null;
  }
  return (
    <div
      class="k-toast k-plate"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="plug" size={15} />
      <b>{nameInView.value} is in its place</b>
      <span>{n === 1 ? 'One cord to the room is out.' : `${n} cords to the room are out.`}</span>
      <button
        type="button"
        class="k-link"
        data-cue="ui_confirm"
        onClick={() => {
          plugRoom();
          cordsOut.value = null;
        }}
      >
        Connect them
      </button>
    </div>
  );
}
