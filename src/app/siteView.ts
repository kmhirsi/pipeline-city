// The room as the page sees it: its power and its air (features/site). The store writes it with each snapshot, in the same batch.
import { signal } from '@preact/signals';
import type { SnapSite } from '../worker/protocol';

/** Null before a game. */
export const siteView = signal<SnapSite | null>(null);
