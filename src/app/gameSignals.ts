// The game as the page sees it: the signals the store writes (`store.ts` exports them) and the menu's game reads (`menu/titleGame.ts`).
import { computed, signal } from '@preact/signals';
import type { CrashReport, Snapshot, Speed } from '../worker/protocol';

/** Latest sim snapshot (null until the sim has started). */
export const snapshot = signal<Snapshot | null>(null);
/** A new game runs at 4 ticks a second, shown as 1x: the pace the game is designed around. */
export const DEFAULT_SPEED: Speed = 4;
export const speed = signal<Speed>(DEFAULT_SPEED);
/** The last running speed: what a resume goes back to, and what the speed control shows while paused. */
export const lastRunSpeed = signal<Speed>(DEFAULT_SPEED);
/** The report of the sim's last crash (it paused itself); the HUD shows it until it is dismissed (docs/ARCHITECTURE.md "Crash report"). */
export const crash = signal<CrashReport | null>(null);
/** A game that the player chose is starting: its first snapshot has not come, or the world still loads. The menu gives way at once, so the click is seen. */
export const starting = signal(false);
/**
 * The eye is on its way from the menu into the game (`world/frameView.ts` says where it is). The HUD fades in when it is `near`. What opens over the game waits
 * until it is there (null): a level-up, the end card, the tutorial's cards.
 */
export const arriving = signal<'far' | 'near' | null>(null);
/** The player pressed Main menu: the game saves, then the menu comes over its room. */
export const leaving = signal(false);
/** "Save now" was pressed and is not written yet. */
export const saving = signal(false);

/** The game that runs is the saved one that waits behind the main menu, its clock held: the menu's room is the player's own (`menu/titleGame.ts`). */
export const behindMenu = signal(false);
/** The snapshot of the game the player plays. Null: the main menu shows, over the title's room or over the saved game. */
export const played = computed(() => (behindMenu.value ? null : snapshot.value));
