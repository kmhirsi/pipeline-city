// Which step of the View ladder (`ViewLadder.tsx`) the camera is at: Room, Case, Board or Chip.

export type Step = 'room' | 'case' | 'board' | 'chip';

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

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A strip at the edge of the picture thinner than this share is not looked at. */
const STRIP = 0.12;

/** The share of a span (from, length) that another one covers. */
const part = ([at, size]: readonly [number, number], [from, all]: readonly [number, number]): number =>
  Math.max(0, Math.min(at + size, from + all) - Math.max(at, from)) / Math.max(1, all);

/** The share of `area` that the part of `b` inside it fills, by its longer side; 0 for a strip at the edge (the rack under the desk, from the case's view). */
export function shareInside(b: Rect, area: Rect): number {
  const wide = part([b.x, b.w], [area.x, area.w]),
    tall = part([b.y, b.h], [area.y, area.h]);
  return Math.min(wide, tall) < STRIP ? 0 : Math.max(wide, tall);
}

/** The share of `area` that `b` covers. */
export const coverOf = (b: Rect, area: Rect): number =>
  part([b.x, b.w], [area.x, area.w]) * part([b.y, b.h], [area.y, area.h]);

/** The share of the free area from which the camera is at a server rack. */
const FROM_RACK = 0.5;

/** Is the camera at a rack? `rack`: the larger share of the free area that a rack fills; `board`: the board's (the racks stand by the desk's PC too). */
export const atRack = (rack: number, board: number): boolean => rack >= FROM_RACK && rack > board;

/** How far over a border (a share of the size) the camera must go before a step that was held changes. */
const HOLD = 0.07;

/** The same step for what shows different things on each: a camera that rests at a border does not flip it. `was`: the step held now. */
export function heldStep(share: number, room: boolean, was: Step | null): Step {
  const now = stepAt(share, room);
  const near = [stepAt(share * (1 + HOLD), room), stepAt(share * (1 - HOLD), room)];
  return was !== null && !room && near.includes(was) ? was : now;
}
