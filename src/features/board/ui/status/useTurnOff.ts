// The power button's two presses: the first asks, the second turns the PC off. A PC that is off starts with one press.
import { useEffect, useState } from 'preact/hooks';
import { powerButton } from '@/app/store';

/** The question "Turn off?" goes away by itself after this long, for a finger that never leaves the button. */
const ASK_MS = 4000;

export interface TurnOff {
  /** The button asked "Turn off?": the next press does it. */
  asks: boolean;
  press: () => void;
  cancel: () => void;
}

export function useTurnOff(powered: boolean): TurnOff {
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    const t = asks
      ? globalThis.setTimeout(() => {
          setAsks(false);
        }, ASK_MS)
      : undefined;
    return () => {
      globalThis.clearTimeout(t);
    };
  }, [asks]);
  return {
    asks: asks && powered,
    press: () => {
      if (powered && !asks) {
        setAsks(true);
      } else {
        setAsks(false);
        powerButton();
      }
    },
    cancel: () => {
      setAsks(false);
    },
  };
}
