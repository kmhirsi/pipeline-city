// What the hands on the machine sound like (contactCues.ts), and when the director plays it: every part that moves, every cable, both modes.
import { describe, expect, it, vi } from 'vitest';
import { motionFor, motionKinds } from '@/features/board/render/three/buildmotion';
import { cueForContact, soundedParts } from './contactCues';
import * as contacts from './contacts';
import * as audioDirector from './director';
import { MIX } from './mixTokens';

const CUES = new Map<string, (typeof MIX.cues)[number]>(MIX.cues.map((c) => [c.id, c]));
const idOf = (c: contacts.Contact): string | null => cueForContact(c)?.id ?? null;
const plug = (cable: string, at: 'in' | 'out' | 'lie' | 'run'): string | null => idOf({ what: 'plug', cable, at });

/** The motion kinds with no sound of their own: a cable is moved by the hand, which is heard; the panel is told by its door. */
const SILENT = new Set(['cable', 'side']);

describe('a part', () => {
  it('of every kind that moves has a sound as it leaves its seat and as it lands', () => {
    const kinds = motionKinds().filter((k) => !SILENT.has(k));
    expect(soundedParts().toSorted()).toStrictEqual(kinds.toSorted());
    for (const kind of kinds) {
      expect(idOf({ what: 'part', kind, at: 'off' }), `kind ${kind}`).not.toBeNull();
      expect(idOf({ what: 'part', kind, at: 'seat' }), `kind ${kind}`).not.toBeNull();
    }
  });

  it('that is held by something has a sound as it is let go of and as it is held again', () => {
    for (const kind of soundedParts().filter((k) => motionFor(k).keys[0]?.hold === true)) {
      expect(idOf({ what: 'part', kind, at: 'free' }), `kind ${kind}`).not.toBeNull();
      const held = [idOf({ what: 'part', kind, at: 'fix' }), idOf({ what: 'part', kind, at: 'shut' })];
      expect(
        held.some((id) => id !== null),
        `kind ${kind}`,
      ).toBe(true);
    }
  });

  it('sounds like what it is: a stick clicks in, a chip is set down under its lever, a card goes home before its screw', () => {
    expect(idOf({ what: 'part', kind: 'ram', at: 'seat' })).toBe('slot_in');
    expect(idOf({ what: 'part', kind: 'ram', at: 'shut' })).toBe('latch_shut');
    expect(idOf({ what: 'part', kind: 'cpu', at: 'fix' })).toBe('lever_shut');
    expect(cueForContact({ what: 'part', kind: 'gpu', at: 'seat' })).toStrictEqual({ id: 'card_in', delayS: 0 });
    expect(cueForContact({ what: 'part', kind: 'gpu', at: 'fix' })).toStrictEqual({ id: 'screw_in', delayS: 0.1 });
  });

  it('of a kind that is not known is silent', () => {
    expect(cueForContact({ what: 'part', kind: 'nonsense', at: 'seat' })).toBeNull();
  });
});

describe('a plug', () => {
  it.each([
    ['atx', 'plug_power'],
    ['cpu', 'plug_power'],
    ['pcie3', 'plug_power'],
    ['pcmains', 'plug_mains'],
    ['lan', 'plug_lan'],
    ['video', 'plug_video'],
    ['cpufan', 'plug_small'],
    ['fan:front0', 'plug_small'],
    ['panel:USB_3', 'plug_small'],
    ['cord:psu-bay1', 'plug_mains'],
    ['lead:2 to 7', 'plug_lan'],
  ])('%s sounds like %s, in and out', (cable, family) => {
    expect(plug(cable, 'in')).toBe(`${family}_in`);
    expect(plug(cable, 'out')).toBe(`${family}_out`);
  });

  it('that falls and a cable that runs have their own sounds', () => {
    expect(plug('atx', 'lie')).toBe('plug_drop');
    expect(plug('lan', 'run')).toBe('cable_run');
  });
});

const panel = (kind: string): (string | null)[] =>
  (['free', 'off', 'home', 'fix'] as const).map((at) => idOf({ what: 'panel', kind, at }));

describe('the side panel', () => {
  it('is steel with thumbscrews, steel with latches, or glass', () => {
    expect(panel('oem')).toStrictEqual(['screw_out', 'panel_open', 'panel_shut', 'screw_in']);
    expect(panel('matte').slice(0, 3)).toStrictEqual(['latch_open', 'panel_open', 'panel_shut']);
    expect(panel('gamer')).toStrictEqual(['glass_open', null, 'glass_shut', null]);
    expect(panel('show')).toStrictEqual(['glass_open', null, 'glass_shut', null]);
  });
});

/** Every sound of a server and of the rack. */
const RACK = [
  ...['slide', 'arm', 'lid', 'guide', 'riser', 'heatsink', 'plate', 'cpu', 'fan', 'caddy', 'psu'].flatMap((step) =>
    (['free', 'off', 'seat', 'fix', 'stop', 'back', 'run'] as const).map((at) => idOf({ what: 'server', step, at })),
  ),
  idOf({ what: 'rack', at: 'roll' }),
  idOf({ what: 'rack', at: 'stand' }),
];

describe('a server in its rack', () => {
  it('has each of its own sounds, and the PC ones for the same latches and screws', () => {
    const own = MIX.cues
      .map((c): string => c.id)
      .filter((id) => /^(?:rail|server|lid|shroud|caddy|supply|fan|rack)_/u.test(id));
    expect(own.filter((id) => !RACK.includes(id))).toStrictEqual([]);
    expect(idOf({ what: 'server', step: 'slide', at: 'stop' })).toBe('rail_latch');
    expect(idOf({ what: 'server', step: 'nonsense', at: 'off' })).toBeNull();
  });
});

describe('the recorded cues', () => {
  const heard = [
    ...new Set([
      ...RACK,
      'breaker_trip',
      'breaker_set',
      ...soundedParts().flatMap((kind) =>
        (['free', 'off', 'seat', 'fix', 'shut'] as const).map((at) => idOf({ what: 'part', kind, at })),
      ),
      ...['atx', 'lan', 'video', 'pcmains', 'cpufan'].flatMap((c) => [plug(c, 'in'), plug(c, 'out')]),
      plug('atx', 'lie'),
      plug('atx', 'run'),
      ...(['take', 'lie', 'in'] as const).map((at) => idOf({ what: 'key', at })),
      idOf({ what: 'letter', at: 'open' }),
      idOf({ what: 'letter', at: 'shut' }),
      idOf({ what: 'button', at: 'press' }),
      'glass_open',
      'glass_shut',
    ]),
  ].filter((id) => id !== null);

  it.each(heard)('%s has at least three takes, played in turn', (id) => {
    const cue = CUES.get(id);
    expect(cue?.transpose).toBe('fixed');
    expect(cue?.files.length).toBeGreaterThanOrEqual(3);
  });
});

/** The cues that two contacts play on a screen (and none once nobody listens). */
const played = (scene: audioDirector.Scene): unknown[] => {
  const calls: unknown[] = [];
  const d = audioDirector.createDirector({
    playCue: (id, o) => {
      calls.push([id, o?.delayS]);
    },
    setKeyPc: vi.fn<() => void>(),
  });
  d.onScene(scene);
  contacts.hearContacts((c) => {
    d.onContact(c);
  });
  contacts.contact({ what: 'plug', cable: 'atx', at: 'in' });
  contacts.contact({ what: 'part', kind: 'gpu', at: 'fix' });
  contacts.hearContacts(null);
  contacts.contact({ what: 'button', at: 'press' });
  return calls;
};

describe('the director hears the contacts', () => {
  it('the same in the game and in Build my PC', () => {
    expect(played('game')).toStrictEqual([
      ['plug_power_in', 0],
      ['screw_in', 0.1],
    ]);
    expect(played('build')).toStrictEqual(played('game'));
  });

  it.each(['boot', 'menu', 'gallery'] as const)('not on the %s screen', (scene) => {
    expect(played(scene)).toStrictEqual([]);
  });
});
