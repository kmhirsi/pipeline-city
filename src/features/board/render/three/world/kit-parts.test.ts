import { describe, expect, it } from 'vitest';
import { getSpec, specList } from '@/features/board/sim/specs';
import { kitFor } from './kit-parts';

const SLOTS = [
  'cpu0',
  'dimm0',
  'dimm1',
  'atx-plus0',
  'cooler0',
  'rad-front',
  'vrm-sink0',
  'front0',
  'sata0',
  'm20',
  'pcie0',
  'tpm0',
  'helper0',
];

describe('the parts of the kit', () => {
  it('has a part of each kind that goes into the case, of the catalog', () => {
    const kit = kitFor(SLOTS);
    expect(kit.every((d) => getSpec(d.spec)?.kind === d.kind)).toBe(true);
    // (the sinks of the memory's regulators are those of the processor's; the monitor stands in the room)
    const kinds = new Set([...kit.map((d) => d.kind), 'display', 'ram-sink']);
    expect(kinds).toStrictEqual(new Set(specList.map((s) => s.kind)));
  });

  it('puts each in the first slot it fits, and leaves out what has none', () => {
    const kit = kitFor(['cpu0', 'dimm0', 'dimm1', 'atx0']);
    expect(kit.map((d) => `${d.spec}@${d.slot}`)).toStrictEqual([
      'cpu0@cpu0',
      'ram0@dimm0',
      'ram3@dimm0',
      'psu0@atx0',
      'psu2@atx0',
    ]);
  });
});
