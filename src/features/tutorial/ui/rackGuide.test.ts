/* oxlint-disable import/max-dependencies -- the guide is played in a real game, with its room */
// The guide of the server rack: it leads from the shop to a server with clients by its own targets, and each other card comes on the day it matters.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { Game } from '@/worker/game/game';
import { placeRack } from '@/worker/game/site/placeGame';
import { netRig } from '@/worker/game/testkit';
import type { Snapshot } from '@/worker/protocol';
import { pagesOf } from './dialogue';
import { RACK_CARDS } from './rackCards';
import * as guides from './rackGuide';
import { INITIAL_TUTORIAL } from './tutorialTypes';

/** A player at level 14 with a PC on the network. */
function rich(): Game {
  const g = netRig('ssd1');
  g.cfg.levelGating = true;
  g.biz.lvl = 14;
  g.money = 1e6;
  return g;
}

const roomOf = (g: Game, inView: number) => ({ inView, machines: g.biz.machines.map((m) => m.machineSummary()) });
const cardOf = (g: Game, inView = g.id, acks: string[] = []) =>
  guides.rackGuide(g.snapshot(), roomOf(g, inView), { ...INITIAL_TUTORIAL, acks });
const idOf = (g: Game, inView = g.id, acks: string[] = []) => cardOf(g, inView, acks)?.step.id ?? 'none';

/** Does the one thing that the card asks. */
function follow(g: Game): { ok: boolean } {
  const s = g.snapshot(),
    card = cardOf(g),
    targets = card?.step.targets(s) ?? [],
    item = s.inventory.find((i) => targets.includes(`inv:${i.id}`));
  if (item) {
    return g.install(
      item.id,
      targets.find((t) => item.freeSlots.includes(t)),
    );
  }
  if (card?.act === 'plug') {
    return g.connectCable('lan');
  }
  return targets.includes('power') ? g.powerButton() : { ok: true };
}

/** Follows the guide, a step each `TICKS`: the cards in the order they came up, and what the game refused. */
const TICKS = 10;
function play(g: Game, steps: number): { cards: string[]; refused: { ok: boolean }[] } {
  const cards = new Set<string>(),
    refused: { ok: boolean }[] = [];
  for (let i = 0; i < steps * TICKS; i++) {
    if (i % TICKS === 0) {
      cards.add(idOf(g));
      const r = follow(g);
      if (!r.ok) {
        refused.push(r);
      }
    }
    g.biz.first.advanceBaseTick();
  }
  return { cards: [...cards], refused };
}

describe('the guide of the first rack', () => {
  const g = rich();
  const serverOf = (): Game => must(g.biz.machine(2), 'Server 1');

  it('shows the rack in the shop once the player can pay for it', () => {
    expect(cardOf(g)).toMatchObject({ step: { id: 'rackBuy' }, act: 'shop', once: true });
    expect(g.purchase('rack1').ok).toBe(true);
  });

  it('asks for a place in the room before anything else', () => {
    expect(cardOf(g)).toMatchObject({ step: { id: 'rackPlace' }, act: 'place' });
    expect(placeRack(g.biz, 'half', 'under').ok).toBe(true);
  });

  it('leads to the server, then from the empty chassis to the network by its own targets', () => {
    const server = serverOf();
    expect(cardOf(g)).toMatchObject({ step: { id: 'rackGo' }, act: 'server', machine: 2, label: 'Server 1' });
    expect(cardOf(server)?.label).toBe('Server 1, step 1 of 6');
    g.biz.room.sharing = 'hand'; // (for the last card: the player splits the clients himself)
    expect(cardOf(server)?.label).toBe('Server 1, step 1 of 7');
    const { cards, refused } = play(server, 30);
    expect(refused).toStrictEqual([]);
    expect(cards).toStrictEqual([
      'rackOpen',
      'rackFans',
      'rackRear',
      'rackDrive',
      'rackLan',
      'rackOn',
      'rackWait',
      'rackClients',
    ]);
    expect(server.board.devices.filter((d) => d.slot.startsWith('fan-bay'))).toHaveLength(5);
    expect(server.board.devices.filter((d) => d.slot.startsWith('psu-bay'))).toHaveLength(2);
  });

  it('ends by itself where the router shares the clients', () => {
    expect(idOf(serverOf())).toBe('rackClients');
    g.setSharing(true);
    expect(guides.serverServes(roomOf(g, 1).machines)).toBe(true);
    expect(idOf(serverOf())).toBe('none');
  });

  it('is silent once the server has clients, and after Skip', () => {
    const server = serverOf();
    server.setPort('web');
    expect(guides.serverServes(roomOf(g, 1).machines)).toBe(true);
    expect(idOf(g)).toBe('none');
    server.powerButton();
    server.disconnectCable('lan');
    expect(idOf(server, 2, ['rackBuild'])).toBe('rackLan');
    expect(idOf(server, 2, ['rackBuild', 'rackLan'])).toBe('none');
  });
});

type Net = NonNullable<Snapshot['rackNet']>;
type Sensors = NonNullable<Net['controllers'][number]['sensors']>;
interface Over {
  circuit?: Partial<Snapshot['site']['power']['circuits'][number]>;
  sensors?: Partial<Sensors>;
  /** The kind of the rack that the servers stand in. */
  kind?: 'half' | 'full';
  /** The player splits the clients by hand. */
  hand?: true;
}
const SPLIT = { everyday: [1], maths: [1], data: [1], web: [2], secure: [1], compute: [1] };
const WELL: Sensors = {
  watts: 120,
  inletC: 25,
  temps: [],
  supplies: [],
  drives: [],
  driveBays: 16,
  sets: [],
  fans: { good: 5, dead: 0, bays: 5, speed: 0.3 },
  failing: [],
};

const server = (id: number) =>
  machineAccount({
    id,
    kind: 'server',
    name: `Server ${id - 1}`,
    clients: ['web'],
    rack: { id: 'half', unit: 1 },
  });

/** A snapshot with a rack of two servers that serve, and what is changed in it. */
function served(over: Over) {
  const g = rich();
  g.purchase('rack1');
  const s = g.snapshot(),
    net = must(s.rackNet, 'the network of the rack'),
    room = must(s.site.power.circuits[0], 'the circuit of the room'),
    own = must(net.controllers[0], 'the controller'),
    shown: Snapshot = {
      ...s,
      sharing: { mode: over.hand ? 'hand' : 'on', split: SPLIT, idle: null },
      site: {
        ...s.site,
        racks: s.site.racks.map((r) => ({ ...r, kind: over.kind ?? r.kind })),
        power: { ...s.site.power, circuits: [{ ...room, ...over.circuit }] },
      },
      rackNet: { ...net, controllers: [{ ...own, sensors: { ...WELL, ...over.sensors } }] },
    };
  return { s: shown, room: { inView: 1, machines: [machineAccount(), server(2), server(3)] } };
}
const cardIn = (over: Over, acks: string[] = []) => {
  const { s, room } = served(over);
  return guides.rackGuide(s, room, { ...INITIAL_TUTORIAL, acks });
};

describe('the cards that come on their day', () => {
  it('a breaker that is off comes before all, a warm wire with its watts', () => {
    expect(cardIn({ circuit: { closed: false } })).toMatchObject({
      step: { id: 'rackTrip' },
      act: 'room',
      urgent: true,
    });
    const warm = cardIn({ circuit: { warm: true, watts: 2000 } });
    expect(warm?.step.id).toBe('rackWarm');
    expect(warm?.step.goal?.(served({}).s)).toMatch(/2,000 W.*1,840 W all day/u);
  });

  it('a part that dies is a hot swap; memory is not, it needs the server off', () => {
    const fan = [{ place: 'fan bay 2', sign: 'it turns 20% too slow' }];
    expect(cardIn({ sensors: { failing: fan } })).toMatchObject({ step: { id: 'rackSwap' }, machine: 2 });
    expect(cardIn({ sensors: { failing: [{ place: 'memory slot 1', sign: 'errors' }] } })?.step.id).toBe('rackSwitch');
    const dead = { slot: 'drive-bay0', name: 'SSD', wearPct: 0, state: 'dead' } as const;
    expect(cardIn({ sensors: { drives: [dead] } })?.step.goal?.(served({}).s)).toBe('A drive is dead.');
  });

  it('two servers: the uplink they share, then the ways to share for a player who splits by hand, and each once', () => {
    expect(cardIn({})).toMatchObject({ step: { id: 'rackSwitch' }, act: 'servers', once: true });
    expect(cardIn({ hand: true }, ['rackSwitch'])).toMatchObject({ step: { id: 'rackShare' }, act: 'ports' });
    expect(cardIn({ hand: true }, ['rackSwitch', 'rackShare'])).toBeNull();
    expect(cardIn({}, ['rackSwitch'])).toBeNull();
  });

  it('a server in a full rack: its two cords go on two circuits', () => {
    expect(cardIn({ kind: 'full' }, ['rackSwitch', 'rackShare'])?.step.id).toBe('rackCircuits');
  });

  it('a hot room: how hot, and from which level the shop has what cools it', () => {
    const { s, room } = served({}),
      hot: Snapshot = { ...s, site: { ...s.site, climate: { ...s.site.climate, airC: 31.2 } } },
      up = guides.rackGuide(hot, room, INITIAL_TUTORIAL);
    expect(up).toMatchObject({ step: { id: 'rackAir' }, act: 'room', once: true });
    expect(up?.step.goal?.(hot)).toBe('The room is 31 °C. The Shop sells an air conditioner from level 16.');
    const air = { id: 'aircon1', name: 'Air conditioner', kind: 'room', price: 1, affordable: true } as const,
      open = guides.rackGuide({ ...hot, purchases: [air] }, room, INITIAL_TUTORIAL);
    expect(open).toMatchObject({ step: { id: 'rackAir' }, act: 'air' });
  });

  it('the last goal comes at the top level with the full rack, and goes once it is reached', () => {
    const { s, room } = served({}),
      racks: Snapshot['site']['racks'] = [
        ...s.site.racks,
        { id: 'full', kind: 'full', place: 'c', units: 36, depth: 610, gear: [] },
      ],
      top = (at: number | null): Snapshot => ({
        ...s,
        level: { ...s.level, next: null },
        site: {
          ...s.site,
          racks,
          power: { ...s.site.power, full: { part: 0.1, needs: 'more', minutes: 5, goalMinutes: 5, at } },
        },
      }),
      st = { ...INITIAL_TUTORIAL, acks: ['rackSwitch', 'rackShare'] },
      up = guides.rackGuide(top(null), room, st);
    expect(up?.step.id).toBe('rackFill');
    expect(up?.step.goal).toBeUndefined(); // (no number: how far it is shows after the end)
    expect(guides.rackGuide(top(9), room, st)).toBeNull();
  });
});

describe('the guide', () => {
  it('is not there below the level that sells the rack, without the money, or in the sandbox', () => {
    const poor = rich();
    poor.money = 1000;
    const low = rich();
    low.biz.lvl = 13;
    const s = rich().snapshot();
    expect(idOf(poor)).toBe('none');
    expect(idOf(low)).toBe('none');
    expect(guides.rackGuide({ ...s, sandbox: true }, { inView: 1, machines: [] }, INITIAL_TUTORIAL)).toBeNull();
  });

  it('keeps every page short enough for the card, and says overlay, never lens', () => {
    const texts = Object.values(RACK_CARDS).map((c) => c.text),
      lengths = texts.flatMap((t) => pagesOf(t)).map((page) => page.length);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(140);
    expect(texts.join(' ')).not.toMatch(/\blens/iu);
  });
});
