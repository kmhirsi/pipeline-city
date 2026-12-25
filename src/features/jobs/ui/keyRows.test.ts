import { describe, expect, it } from 'vitest';
import { key } from '@/core/ui/testdata';
import { clockText, keyNote, keyRows } from './keyRows';

const tray = [
  key({ id: 1, label: '#75 sign', runnable: false, missing: ['a TPM'], payoutEstimate: 26 }),
  key({ id: 2, label: '#70 calc', late: true, payoutEstimate: 5 }),
  key({ id: 3, label: '#72 scan', deadlineTick: 148, payoutEstimate: 14 }),
];

describe('the rows of the heap list', () => {
  it('puts the runnable keys first in the order they came, and says why the rest cannot run', () => {
    const rows = keyRows({ tray, baseTick: 100 }, null);
    expect(rows.map((r) => [r.name, r.note, r.pay, r.blocked, r.next])).toStrictEqual([
      ['#70 calc', 'Late', '$5', false, true],
      ['#72 scan', '0:48', '$14', false, false],
      ['#75 sign', 'Needs a TPM', '$26', true, false],
    ]);
  });

  it('marks the pick, not the first one, and never a key that cannot run', () => {
    const next = (held: number | null) =>
      keyRows({ tray, baseTick: 0 }, held)
        .filter((r) => r.next)
        .map((r) => r.id);
    expect(next(3)).toStrictEqual([3]);
    expect(next(1)).toStrictEqual([]);
    expect(keyRows({ tray: tray.slice(0, 1), baseTick: 0 }, null)[0]?.next).toBe(false);
  });

  it('writes the time as minutes and seconds', () => {
    expect([-3, 8, 60, 725].map((t) => clockText(t))).toStrictEqual(['0:00', '0:08', '1:00', '12:05']);
  });

  it('has a line for a full port and for a heap that cannot run', () => {
    expect(keyNote({ tray, plugged: null })).toBeNull();
    expect(keyNote({ tray, plugged: key({ label: '#71 log' }) })).toBe('#71 log is in the port. Your pick goes next.');
    expect(keyNote({ tray: tray.slice(0, 1), plugged: null })).toBe('This PC cannot run these keys.');
  });
});
