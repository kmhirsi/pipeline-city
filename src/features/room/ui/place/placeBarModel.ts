// The bar of the places as a small map of each wall (PlaceBar.tsx draws it): the bays side by side as the eye sees them, their boards one over the other. Pure.
import type * as choice from '@/app/placeChoices';

export interface Cell {
  choice: choice.Choice;
  /** The word in the cell: which board, or the place itself. */
  word: string;
}

export interface Column {
  /** The bay, or null: a place of its own. */
  bay: string | null;
  /** From the top down. */
  cells: Cell[];
}

/** The order across the picture: over the desk to the glass; the back wall is seen the other way round. */
const ORDER: Readonly<Record<choice.Side, readonly string[]>> = {
  desk: ['bench', 'desk', 'under'],
  back: ['e', 'd', 'c', 'b', 'a'],
  west: ['w'],
};
const BAY: Readonly<Partial<Record<string, string>>> = { w: 'Shelf' };
const BOARD: Readonly<Partial<Record<string, string>>> = { low: 'Foot', mid: 'Middle', high: 'Upper' };

/** The columns of one wall: the places that are made for what is in the hand. */
export function columnsOf(choices: readonly choice.Choice[], side: choice.Side): Column[] {
  return ORDER[side].flatMap((at) => {
    const own = choices.filter((c) => c.suits && c.side === side && c.id.split('-')[0] === at);
    if (own.length === 0) {
      return [];
    }
    const shelf = own.some((c) => c.id.includes('-')),
      cells = own.toReversed().map((c) => ({ choice: c, word: BOARD[c.id.split('-')[1] ?? ''] ?? c.name }));
    return [{ bay: shelf ? (BAY[at] ?? `Bay ${at.toUpperCase()}`) : null, cells }];
  });
}

/** The walls that have a place made for it, each with how many take it now. */
export function sidesOf(
  choices: readonly choice.Choice[],
  sides: readonly { id: choice.Side; name: string }[],
): { id: choice.Side; name: string; free: number }[] {
  return sides
    .filter(({ id }) => choices.some((c) => c.suits && c.side === id))
    .map(({ id, name }) => ({
      id,
      name,
      free: choices.filter((c) => c.side === id && c.why === null && !c.here).length,
    }));
}
