// The motion of every kind of part (buildmotion.ts). The seconds of a key are the real ones: a small part takes about a second, a heavy one longer.
import { BOARD_PART_MOTIONS } from './board-parts';
import { SHELL_PART_MOTIONS } from './shell-parts';
import type { Motion } from './types';

export const MOTIONS: Record<string, Motion> = { ...BOARD_PART_MOTIONS, ...SHELL_PART_MOTIONS };
