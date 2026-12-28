// The label at the place under the pointer (docs/ROOM_PLACES.md "In the hand"): what is in the hand, the place, and the power that is free there, or why it does not go.
import type { JSX } from 'preact';
import type * as choice from '@/app/placeChoices';
import * as hand from '@/app/placeHand';

function What({ of, at }: { of: choice.InHand; at: choice.Choice | undefined }): JSX.Element {
  if (!at) {
    return <b>{of.name}</b>;
  }
  return (
    <>
      <b>{at.here ? `${of.name} stands here` : at.name}</b>
      <span>{at.why ?? at.power}</span>
      {at.why === null && at.notes !== '' && <span>{at.notes}</span>}
    </>
  );
}

export function PlaceTag(): JSX.Element | null {
  const of = hand.placeHand.value,
    point = hand.placePoint.value,
    at = hand.placeChoices.value.find((c) => c.id === hand.placeOver.value);
  return (
    of &&
    point && (
      <div
        class={`spot-tag k-plate ${at && at.why !== null ? 'bad' : ''}`}
        aria-hidden="true"
        // (it stays in the picture: under the top bar, and off the sides)
        style={{
          transform: `translate(clamp(8rem, ${point.x}px, 100vw - 8rem), max(9.6rem, ${point.y}px)) translate(-50%, calc(-100% - 1rem))`,
        }}
      >
        <What of={of} at={at} />
      </div>
    )
  );
}
