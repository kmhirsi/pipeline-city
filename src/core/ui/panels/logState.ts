// The state of the Jobs window: whether it is open, its page, the machine it is about, and the order of the history and the job picked there.
import { signal } from '@preact/signals';

export const logOpen = signal(false);
export const toggleLog = (): void => {
  logOpen.value = !logOpen.value;
};
export const closeLog = (): void => {
  logOpen.value = false;
};
export const logTab = signal<'now' | 'deals' | 'past'>('now');
/** One machine alone, or null: the whole business. */
export const logMachine = signal<number | null>(null);
export const picked = signal<number | null>(null);
export const order = signal<'new' | 'slow'>('new');
