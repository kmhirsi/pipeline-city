import { expect, test } from 'vitest';
import { alertOf } from '../../sim/alerts/words';
import { cardOf } from './pickAlert';

const at = (part: string | null, place: string | null) =>
  cardOf(alertOf({ id: 'x', level: 'warn', title: 'x', text: 'x', fix: '', part, at: place }));

test('a click opens the card of the loose plug, else of the part, else of the empty socket', () => {
  expect(at('dev1', 'seat.atx')).toBe('cable.atx');
  expect(at('dev2', 'dev1')).toBe('dev2');
  expect(at(null, 'cpu0')).toBe('cpu0');
  expect(at(null, null)).toBeNull();
});
