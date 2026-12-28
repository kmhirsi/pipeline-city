import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { lockOf } from '../../progress/levelui';
import { LockBadge } from './OwnedFoot';

/** What the shop says for a part that it does not sell now. `isPlan`: the internet plan that the player has. */
export function Closed({
  s,
  offer,
  isPlan,
}: {
  s: Snapshot;
  offer: Snapshot['purchases'][number] | undefined;
  isPlan: boolean;
}): JSX.Element {
  if (isPlan) {
    return (
      <p class="bb-why">
        <Icon name="check" size={12} /> This is your plan now
      </p>
    );
  }
  const lock = offer && lockOf(s, offer.id, offer);
  return lock ? (
    <p class="bb-why">
      <LockBadge lock={lock} /> {lock.name}
    </p>
  ) : (
    <p class="bb-why">
      <Icon name="lock" size={12} /> {offer?.blocked ?? 'Not for sale yet'}
    </p>
  );
}
