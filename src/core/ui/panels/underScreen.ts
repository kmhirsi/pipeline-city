import { computed, signal } from '@preact/signals';
import { buildOpen, galleryOpen, settingsOpen } from '../state';
import { loadOffer } from './loadgame';
import { newGameOpen } from './newGameState';

/** One of the menu's screens is open over it: New game, Load confirm, Settings, Build my PC or the Gallery. */
export const underScreen = computed(
  () => newGameOpen.value || loadOffer.value !== null || settingsOpen.value || galleryOpen.value || buildOpen.value,
);

/** Settings shows the room behind it while the player holds "Hold to peek". */
export const peeking = signal(false);
