// What a click on an alert does in the game, on its mark and on its line in the list: the same card as a click on the part, on the empty socket or on the
// loose plug.
import { selected } from '@/app/hover';
import type { Alert } from '../../sim/alerts/types';

/** The id the card is about; null when the alert is about no thing of the world. */
export const cardOf = ({ at, part }: Alert): string | null =>
  at?.startsWith('seat.') === true ? at.replace(/^seat\./u, 'cable.') : (part ?? at);

/** False: there is nothing to pick. */
export function pickAlert(a: Alert): boolean {
  const id = cardOf(a);
  if (id !== null) {
    selected.value = id;
  }
  return id !== null;
}
