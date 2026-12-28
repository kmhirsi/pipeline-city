import { toasts, toastsWait } from '../state';

/** The hint toast on screen. Held while a menu screen or the laptop is open (SPEC 4.10): a toast never covers a menu row. The newest shows after it closes. */
export function visibleToasts(): typeof toasts.value {
  return toastsWait() ? [] : toasts.value.slice(-1);
}
