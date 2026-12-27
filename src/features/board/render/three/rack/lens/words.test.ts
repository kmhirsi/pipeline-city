// The words of the overlays at a rack.
import { describe, expect, it, test } from 'vitest';
import { offState, runningState } from '../state';
import { rackNow, serverNow } from './testkit';
import { partWords, totalOf, wordsOf } from './words';
import type * as wordsTypes from './words';

type LensMode = wordsTypes.LensMode;

const says = (mode: LensMode, now: wordsTypes.RackNow): string[] => wordsOf(mode, now).map((w) => w.text);
/** (in the Airflow overlay the page has a box for each server) */
const MODES: LensMode[] = ['power', 'net', 'work', 'status'];

const well = runningState(0.5),
  hurt = {
    ...well,
    fans: [{ speed: 0, failed: true }, ...well.fans.slice(1)],
    supplies: [...well.supplies.slice(0, 1), { live: true, failed: true, watts: 0 }],
  };

describe('the words of the devices', () => {
  it('say what a server does in each overlay', () => {
    const now = rackNow([serverNow()]);
    expect(MODES.map((m) => says(m, now)[0])).toStrictEqual([
      'SERVER 1 · 100 W',
      'SERVER 1 · 400 Mbit/s',
      'SERVER 1 · 50% BUSY',
      'SERVER 1 · RUNS THE OS',
    ]);
  });

  it('say only that a server is off', () => {
    const now = rackNow([serverNow({ state: { ...well, power: 'standby' }, watts: 0, mbps: 0 })]);
    expect(MODES.slice(0, 3).map((m) => says(m, now)[0])).toStrictEqual(
      Array.from({ length: 3 }, () => 'SERVER 1 · OFF'),
    );
  });

  it('call for a person when a part is dead, a cord has no power or the cable is out', () => {
    const now = rackNow([serverNow({ state: hurt, offline: true })]);
    const words = (['power', 'net'] as const).map((m) => wordsOf(m, now)[0]);
    expect(words.map((w) => w?.text)).toStrictEqual(['SERVER 1 · 100 W, ONE SUPPLY IS DEAD', 'SERVER 1 · NO LINK']);
    expect(words.map((w) => w?.tone)).toStrictEqual(['warn', 'warn']);
    const dark = rackNow([serverNow({ state: offState() })]);
    expect(says('power', dark)[0]).toBe('SERVER 1 · NO POWER');
  });

  it('say what the gear hands on, and the way to the router', () => {
    const now = rackNow([]);
    expect(says('power', now)).toStrictEqual([
      'BATTERY SUPPLY · 220 W',
      'STRIP A · 0.5 A',
      'STRIP B · 1.0 A',
      expect.stringMatching(/^SWITCH · \d+ W$/u),
    ]);
    expect(says('net', now)).toStrictEqual(['UPLINK · 400 OF 1,000 Mbit/s']);
    expect(says('net', { ...now, uplink: null })).toStrictEqual(['SWITCH · NO CABLE TO THE ROUTER']);
  });

  it('say when the battery carries the rack, and which strip is dead', () => {
    const now = rackNow([], {
      battery: { mode: 'battery', charge: 0.62, watts: 220, worn: false },
      strips: { a: { amps: 0, tripped: false }, b: { amps: 0, tripped: true } },
    });
    expect(says('power', now).slice(0, 3)).toStrictEqual([
      'BATTERY SUPPLY · ON ITS BATTERY, 62%',
      'STRIP A · 0.0 A',
      'STRIP B · NO POWER',
    ]);
  });
});

test('the words are none in the Airflow overlay: the page has a box for each server', () => {
  const now = rackNow([serverNow({ state: hurt })]);
  expect([wordsOf('air', now), partWords('air', hurt), totalOf('air', now)]).toStrictEqual([[], [], null]);
});

describe('the word of a rack from afar', () => {
  it('adds up its servers', () => {
    const two = rackNow([serverNow(), serverNow({ unit: 3, load: 1 })]);
    expect(MODES.map((m) => totalOf(m, two)?.text)).toStrictEqual([
      expect.stringMatching(/^HALF RACK · 2\d\d W$/u),
      'HALF RACK · 800 Mbit/s',
      'HALF RACK · 75% BUSY',
      undefined,
    ]);
  });

  it('says the one problem, or how many there are', () => {
    const one = serverNow({ offline: true });
    expect(totalOf('net', rackNow([one]))?.text).toBe('HALF RACK · SERVER 1 · NO LINK');
    expect(totalOf('net', rackNow([one, one]))?.text).toBe('HALF RACK · 2 PROBLEMS');
  });

  it('says nothing of an empty rack', () => {
    expect(totalOf('power', { ...rackNow([]), power: {} })).toBeNull();
  });
});

describe('the words of the parts of an open server', () => {
  it('leave out a place that is empty', () => {
    const s = { ...runningState(0.5) };
    s.cards = [{ work: 0, tempC: 25, empty: true }, ...s.cards.slice(1)];
    const texts = partWords('power', s).map((w) => w.text);
    expect(texts.some((t) => t.startsWith('CARD 1'))).toBe(false);
    expect(texts.some((t) => t.startsWith('CARD 2'))).toBe(true);
  });

  it('say which supply is dead', () => {
    expect(partWords('power', hurt).find((w) => w.at === 'supply 1')?.text).toBe('SUPPLY 2 IS DEAD');
  });

  it('are none for a server that is off', () => {
    expect(MODES.flatMap((m) => partWords(m, offState()))).toStrictEqual([]);
  });
});
