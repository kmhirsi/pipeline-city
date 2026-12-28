// How long the last deal stays on the screen. The sim keeps it longer: a paused game has no clock.
import { signal } from '@preact/signals';

const SHOWN_MS = 12_000;
/** A whole machine costs more, and the eye first follows it through the room. */
const WHOLE_SHOWN_MS = 25_000;

/** The deal (its number) that is no news any more. */
export const oldDeal = signal(0);

/** Ends the news of a deal after some seconds. Returns what stops the clock. */
export function endDeal(seq: number, whole = false): () => void {
  const t = setTimeout(
    () => {
      oldDeal.value = seq;
    },
    whole ? WHOLE_SHOWN_MS : SHOWN_MS,
  );
  return () => {
    clearTimeout(t);
  };
}
