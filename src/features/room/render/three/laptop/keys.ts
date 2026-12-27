// The laptop's keys (pure): where each is and what is printed on it. A 14 inch board of our own: a half-high function row, five rows of 15 units,
// an inverted T of arrows. `body.ts` builds them, `print.ts` prints them.
import { WELL } from './plan';

/** A key: its middle and size in millimetres on the deck, its legend (`over`: the shifted sign above it), and whether it wears the accent. */
export interface LaptopKey {
  x: number;
  z: number;
  w: number;
  d: number;
  label: string;
  over: string;
  accent: boolean;
}

/** A unit across, a row down, the function row, the gap between two caps, and the one between the up and the down arrow (mm). */
const U = 18.2,
  ROW = 18.2,
  FN = 11,
  GAP = 2.6,
  SPLIT = 0.9;
/** The keys of the violet accent, as on the desk's keyboard. */
const ACCENT = new Set(['Esc', 'Enter']);

/** A key as the rows list it: its legend (two signs: the shifted one first) and its width in units. */
type Entry = readonly [legend: string, units?: number];
const each = (legends: string): Entry[] => legends.split(' ').map((l) => [l] as const);
const ROWS: readonly (readonly Entry[])[] = [
  each('Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 PrtSc Del'),
  [...each('~` !1 @2 #3 $4 %5 ^6 &7 *8 (9 )0 _- +='), ['Back', 2]],
  [['Tab', 1.5], ...each('Q W E R T Y U I O P {[ }]'), ['|\\', 1.5]],
  [['Caps', 1.75], ...each('A S D F G H J K L :; "\''), ['Enter', 2.25]],
  [['Shift', 2.25], ...each('Z X C V B N M <, >. ?/'), ['Shift', 2.75]],
  [['Ctrl', 1.25], ['Fn'], ['OS'], ['Alt', 1.25], ['', 5.5], ['Alt'], ['Ctrl']],
];
/** The rows whose two-letter legends are a pair of signs, not a word. */
const PAIRS = new Set([1, 2, 3, 4]);

const WEST = (-15 * U) / 2,
  NORTH = WELL.z - (FN + 5 * ROW) / 2;

/** The arrows: up over down between left and right, each half a row high, at the board's south east corner. */
function arrows(): LaptopKey[] {
  const d = (ROW - GAP - SPLIT) / 2,
    south = NORTH + FN + 5 * ROW - (GAP + d) / 2;
  const list = [
    ['<', 0, 0],
    ['^', 1, d + SPLIT],
    ['v', 1, 0],
    ['>', 2, 0],
  ] as const;
  return list.map(([label, col, up]) => ({
    x: WEST + (12.5 + col) * U,
    z: south - up,
    w: U - GAP,
    d,
    label,
    over: '',
    accent: false,
  }));
}

/** The keys of row `r`. */
function rowKeys(row: readonly Entry[], r: number): LaptopKey[] {
  const deep = r === 0 ? FN : ROW,
    z = r === 0 ? NORTH + FN / 2 : NORTH + FN + (r - 0.5) * ROW;
  let u = 0;
  return row.map(([legend, units = 1]) => {
    const pair = PAIRS.has(r) && legend.length === 2,
      x = WEST + (u + units / 2) * U;
    u += units;
    return {
      x,
      z,
      w: units * U - GAP,
      d: deep - GAP,
      label: pair ? legend.slice(1) : legend,
      over: pair ? legend.slice(0, 1) : '',
      accent: ACCENT.has(legend),
    };
  });
}

/** Every key of the board. */
export const laptopKeys = (): LaptopKey[] => [...ROWS.flatMap((row, r) => rowKeys(row, r)), ...arrows()];
