// What an alert says to do, on every screen that shows one: the words of the adviser when it speaks of this alert. A part that the player cannot have now is not named.
import { snapshot } from '@/app/store';
import type { Alert } from '@/features/board/sim/alerts/types';
import { needsPart } from './alertRules';
import { adviceNow } from './nextNow';

/** Empty: nothing that the player can do now. */
export function fixOf(alert: Alert): string {
  const own = adviceNow.value.find((a) => a.id === `alert:${alert.id}`);
  if (own?.fix) {
    return own.why === alert.text ? alert.fix : own.why;
  }
  return needsPart(alert) && snapshot.value?.sandbox !== true ? '' : alert.fix;
}
