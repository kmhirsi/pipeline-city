// The map of a wall in the bar of the places: the order is what the eye sees.
import { describe, expect, it } from 'vitest';
import { choicesFor, SIDES } from '@/app/placeChoices';
import type * as choice from '@/app/placeChoices';
import { columnsOf, sidesOf } from './placeBarModel';

const choicesOf = (what: choice.InHand['what']) =>
  choicesFor({ thing: { machine: 2 }, what, name: 'PC 2', from: null }, { machines: [], site: undefined });
const PC = choicesOf({ kind: 'pc', caseTier: 0 });
const FULL = choicesOf({ kind: 'full' });

describe('the map of the places', () => {
  it('shows the bays of the back wall as the eye sees them, the upper board at the top', () => {
    const bays = columnsOf(PC, 'back');
    expect(bays.map((c) => c.bay)).toStrictEqual(['Bay E', 'Bay D', 'Bay C', 'Bay B', 'Bay A']);
    // (the shelves of D, under the air conditioner, and E have two boards)
    expect(bays.map((c) => c.cells.length)).toStrictEqual([2, 2, 3, 3, 3]);
    expect(bays[4]?.cells.map((c) => c.word)).toStrictEqual(['Upper', 'Middle', 'Foot']);
  });

  it('shows no place that is not made for the thing', () => {
    expect(columnsOf(FULL, 'desk')).toStrictEqual([]);
    expect(columnsOf(FULL, 'back').every((c) => c.bay === null)).toBe(true);
    expect(sidesOf(FULL, SIDES).map((s) => s.id)).toStrictEqual(['back']);
  });

  it('counts the free places of each side', () => {
    expect(sidesOf(PC, SIDES).map((s) => s.id)).toStrictEqual(['desk', 'back', 'west']);
    expect(sidesOf(PC, SIDES).every((s) => s.free > 0)).toBe(true);
  });
});
