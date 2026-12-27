// The room as the page sees it: its racks, its power and its air (features/site). It is one for the business, so every machine's snapshot has the same.
import { computed } from '@preact/signals';
import { snapshot } from './store';

/** Null before a game. */
export const siteView = computed(() => snapshot.value?.site ?? null);
