import { expect, test } from 'vitest';
import { boardSlots, createBoard, install } from './index';
import { BOARD_TIERS, CASE_TIERS, DEVICE_SPECS } from './specs';
import { placeName } from './slotNames';

test('each place has a name that a player knows, counted from 1', () => {
  expect(['m20', 'dimm3', 'cpu0', 'atx-plus0', 'sata1', 'drive-bay15'].map((s) => placeName(s))).toStrictEqual([
    'M.2 slot 1',
    'memory slot 4',
    'processor socket',
    'ATX+ power supply bay',
    'SATA drive bay 2',
    'drive bay 16',
  ]);
  expect(['front1', 'rad-top', 'cooler0.fan0', 'vrm-sink0.fan0'].map((s) => placeName(s))).toStrictEqual([
    'front fan mount 2',
    'radiator place at the top',
    'cooler fan spot 1',
    'heatsink fan spot 1',
  ]);
});

/** The refusals of every part in every slot of every board, in each case. */
const reasons = BOARD_TIERS.flatMap((b) =>
  CASE_TIERS.flatMap((c) => {
    const board = { ...createBoard(b.tier), caseTier: c.tier };
    const slots = [undefined, ...boardSlots(board).map((s) => s.id)];
    return Object.values(DEVICE_SPECS).flatMap((d) => slots.map((s) => install(structuredClone(board), d.id, s)));
  }),
).flatMap((r) => (r.ok ? [] : [r.reason]));

test('no refusal shows the id or the type of a slot', () => {
  const raw =
    /\b(?:cpu|dimm|pcie|sata|m2|atx|cooler|front|top|rear|fan|tpm|helper)\d+\b|\b(?:socket-s|heatsink-s|(?:psu|fan|drive)-bay|(?:vrm|ram)-sink|atx-plus|dimm)\b/u;
  expect(reasons.length).toBeGreaterThan(100);
  expect([...new Set(reasons)].filter((r) => raw.test(r))).toStrictEqual([]);
});
