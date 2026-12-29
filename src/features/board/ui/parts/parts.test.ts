// The Parts tab on real machines: its rows, what fits in a place, and what changes. The offers must go in when they are pressed.
import { assert, describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { bareServer, fitServer } from '@/worker/game/server.testkit';
import { rig } from '@/worker/game/testkit';
import { fullRate, heatChanges } from './partsGain';
import type * as offerTypes from './partsOffers';
import { offersAt, offersKey } from './partsOffers';
import type * as rowTypes from './partsRows';
import { placeRows, rowGroups } from './partsRows';

const rowOf = (g: Game, id: string): rowTypes.PlaceRow => {
  const row = placeRows(g.snapshot()).find((r) => r.id === id);
  assert.exists(row);
  return row;
};
const at = (g: Game, id: string, rate: number | null = null): offerTypes.Offers =>
  offersAt(g.snapshot(), rowOf(g, id), rate);
const names = (list: readonly { spec: string }[]): string[] => list.map((o) => o.spec);

/** The first place of each row that shows. */
const placesOf = (g: Game): rowTypes.PlaceRow[] =>
  rowGroups(placeRows(g.snapshot())).flatMap((x) => x.rows.slice(0, 1));

/** Free places that show as one row, by their names. */
const freeOnes = (g: Game): string[] =>
  rowGroups(placeRows(g.snapshot()))
    .filter((x) => x.rows.length > 1 && x.rows[0]?.name === null)
    .map((x) => x.label);

/** The note of each fitted drive. */
const driveNotes = (g: Game): rowTypes.PlaceRow['notes'] =>
  placeRows(g.snapshot()).flatMap((r) => (r.kind === 'storage' && r.dev ? r.notes : []));

/** A PC that runs, as every one of these tests begins. */
const pc = (): Game => rig('ssd1');

const server = (): Game => {
  const g = bareServer();
  fitServer(g);
  g.money = 1e7;
  return g;
};

/** Presses each offer of each place on a new machine: how many went in, and what was refused. `most`: the offers of one place that it presses. */
function pressAll(make: () => Game, most = Infinity): { went: number; refused: string[] } {
  const g = make(),
    refused: string[] = [];
  let went = 0;
  for (const { id, kind } of placesOf(g)) {
    const { better, rest, stays, offFirst } = at(g, id);
    for (const o of stays === null ? [...better, ...rest].slice(0, most) : []) {
      const m = make();
      if (offFirst) {
        m.powerButton();
      }
      const r = m.buyFit({ id: o.spec, slotId: kind === 'board' || kind === 'case' ? undefined : id });
      if (r.ok) {
        went++;
      } else {
        refused.push(`${id} ${o.spec}: ${r.reason}`);
      }
    }
  }
  return { went, refused };
}

/** The place of the drive with the OS. */
const osPlace = (g: Game): string => g.board.devices.find((d) => d.id === g.os?.deviceId)?.slot ?? '';

/** Buys a part and puts it in a place. */
function put(g: Game, spec: string, slot: string): void {
  const bought = g.purchase(spec);
  assert(bought.ok);
  expect(g.install(bought.invId, slot).ok).toBe(true);
}

const isWatts = ({ label, text }: { label: string; text: string }): boolean => label === 'Power' && text.endsWith(' W');

describe('the rows', () => {
  it('have each place once, with its part, and the processor first', () => {
    const rows = placeRows(pc().snapshot());
    expect(rows[0]).toMatchObject({ id: 'cpu0', label: 'Processor', spec: 'cpu1' });
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows.map((r) => r.label)).toContain('Motherboard');
    expect(rows.some((r) => r.id === 'display0')).toBe(false);
    expect(driveNotes(pc())).toStrictEqual([{ text: 'holds the OS', tone: '' }]);
  });

  it('show equal free places as one, and the radiator once', () => {
    expect(freeOnes(pc())).toContain('Memory');
    expect(placeRows(pc().snapshot()).filter((r) => r.kind === 'radiator')).toHaveLength(1);
  });
});

describe('the name of a place', () => {
  it('counts from 1, for an M.2 place too', () => {
    const s = pc().snapshot(),
      m2 = ['m20', 'm21'].map((id) => ({ id, type: 'm2' as const, deviceId: null }));
    const rows = placeRows({ ...s, slots: [...s.slots.filter((x) => x.type !== 'm2'), ...m2] });
    expect(rows.filter((r) => r.id.startsWith('m2')).map((r) => r.label)).toStrictEqual(['M.2 drive 1', 'M.2 drive 2']);
  });
});

describe('what fits in a place', () => {
  it('has the better ones apart, what lies in Parts first, and never the part that is there', () => {
    const g = pc();
    const { better, rest } = at(g, 'cpu0');
    expect(names(better)).toContain('cpu2');
    expect(names(rest)).toContain('cpu0');
    expect(names([...better, ...rest])).not.toContain('cpu1');
    g.purchase('cpu2');
    expect(at(g, 'cpu0').better[0]).toMatchObject({ spec: 'cpu2', owned: true, price: null });
  });

  it('every offer goes in with one press, and what is hidden is refused for a reason', () => {
    expect(pressAll(pc).refused).toStrictEqual([]);
    const hidden = placesOf(pc()).flatMap(({ id }) => at(pc(), id).hidden);
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden.every((h) => h.why.length > 5)).toBe(true);
  });

  it('keeps the drive of the OS where it is, and says why', () => {
    const g = pc();
    expect(at(g, osPlace(g)).stays).toContain('OS');
    expect(at(g, 'cpu0').stays).toBeNull();
  });

  it('a pump waits for its radiator', () => {
    const g = pc();
    expect(at(g, 'cooler0').hidden.find((h) => h.spec === 'cooler2')?.why).toContain('radiator');
    put(g, 'rad1', 'rad-front');
    expect(names(at(g, 'cooler0').better)).toContain('cooler2');
  });

  it('says what the player cannot pay, and is worked out again when that changes', () => {
    const g = pc(),
      before = offersKey(g.snapshot(), rowOf(g, 'cpu0'), null);
    g.money = 0;
    expect(at(g, 'cpu0').better.every((o) => o.poor)).toBe(true);
    expect(offersKey(g.snapshot(), rowOf(g, 'cpu0'), null)).not.toBe(before);
  });

  it('is so for a server that runs too', () => {
    expect(placesOf(server()).map((x) => x.label)).toStrictEqual(
      expect.arrayContaining(['Processor 1', 'Memory 1', 'Drive 1']),
    );
    const { went, refused } = pressAll(server, 2);
    expect(refused).toStrictEqual([]);
    expect(went).toBeGreaterThan(5);
  });
});

describe('what changes', () => {
  it('gives the jobs a minute when the machine has worked enough, and the watts', () => {
    const [with_] = at(pc(), 'cpu0', 12).better,
      jobs = with_?.changes.find((c) => c.label === 'Jobs a minute');
    expect(jobs?.text).toMatch(/^about 12 → \d+$/u);
    expect(with_?.changes.some(isWatts)).toBe(true);
    expect(at(pc(), 'cpu0').better[0]?.changes[0]).toMatchObject({ label: 'Work', tone: 'good' });
    expect(fullRate({ programsPerMinute: 6, load: 0.5 })).toBe(12);
    expect(fullRate({ programsPerMinute: 6, load: 0.1 })).toBeNull();
  });

  it('gives the numbers of another part, and only the heat that a player feels', () => {
    const ram = at(pc(), 'dimm0').better[0]?.changes[0];
    expect(ram).toMatchObject({ label: 'Memory', tone: 'good' });
    expect(heatChanges({ cpu: 60, ram: 40, vrm: 70 }, { cpu: 52, ram: 41, vrm: Infinity })).toStrictEqual([
      { label: 'Board regulator', text: '70° → burns out', tone: 'bad' },
      { label: 'Processor', text: '60° → 52°', tone: 'good' },
    ]);
  });
});
