// Which step of the View ladder (`ViewLadder.tsx`) the camera is at: Room, Case, Board or Chip.

type Step = 'room' | 'case' | 'board' | 'chip';

/**
 * The board's size on screen, as a share of the free area (the window less what the HUD covers), from which each step starts.
 * Measured at the four flights on a 16:9 window: the room .22, the case .41, the board .56, the die 7.
 */
const FROM_CASE = 0.34;
const FROM_BOARD = 0.485;
const FROM_CHIP = 2.2;

/**
 * The step for a board that fills `share` of the free area. `room`: the world says the camera is at the room view. That wins over the size:
 * on a phone the room view frames the machine as closely as the case view does.
 */
export function stepAt(share: number, room: boolean): Step {
  if (room) {
    return 'room';
  }
  if (share >= FROM_CHIP) {
    return 'chip';
  }
  if (share >= FROM_BOARD) {
    return 'board';
  }
  return share >= FROM_CASE ? 'case' : 'room';
}
