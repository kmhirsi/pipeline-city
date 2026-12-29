/* oxlint-disable import/max-dependencies -- the copy of a PC and of a server, with the room, the rack and the messages */
import { describe, expect, it } from 'vitest';
import { layoutOf } from '../../board/sim/buildspecs';
import { requireDefined } from '../../board/sim/requireDefined';
import { Game } from '@/worker/game/game';
import { placePc } from '@/worker/game/site/placeGame';
import { PLACES } from '@/worker/game/site/places';
import { handleMessage, newHost } from '@/worker/host';
import { rackRig } from '@/worker/game/rack.testkit';
import { netRig } from '@/worker/game/testkit';
import { copyMachine, copyPlanOf, nextName, planOf } from './copyMachine';
import { DELIVERY } from './machineOffers';

const built = ({ board, os }: Game): unknown => {
  const { parts, ...rest } = layoutOf({
    caseTier: board.caseTier,
    boardTier: board.tier,
    devices: board.devices,
    os: os?.spec.tier ?? 0,
  });
  return { ...rest, parts: parts.toSorted((a, b) => a.slot.localeCompare(b.slot)) };
};

/** A PC that works, on the network, with this much money. */
const pc = (money = 1_000_000, gated = false): Game => {
  const g = netRig('ssd1');
  g.cfg.levelGating = gated;
  g.money = money;
  return g;
};

/** The free places that take the biggest case. */
const BIG_PLACES = PLACES.filter((p) => p.takes.includes('pc') && !['under', 'desk'].includes(p.id)).map((p) => p.id);

const copyOf = (g: Game): Game => {
  const r = copyMachine(g);
  return requireDefined(r.ok ? g.biz.machine(r.machine) : undefined, r.ok ? 'no machine' : r.reason);
};

const ssd = (g: Game): unknown => copyPlanOf(g).lines.find((l) => l.spec === 'ssd1');

describe('a copy of a PC', () => {
  it('has the same parts in the same slots, its OS and its cables, and starts', () => {
    const g = pc(),
      made = copyOf(g);
    expect(built(made)).toStrictEqual(built(g));
    expect(made.missingCables()).toStrictEqual([]);
    expect(made.lan).not.toBeNull();
    expect(made.powered).toBe(false);
    expect(g.biz.inView).toBe(made);
    expect(made.powerButton()).toMatchObject({ ok: true });
  });

  it('costs what the plan says, to the dollar', () => {
    const g = pc(),
      { total, why } = copyPlanOf(g);
    expect(why).toBeNull();
    copyOf(g);
    expect(g.money).toBe(1_000_000 - total);
  });

  it('costs its parts at the price of the shop and the delivery, and leaves nothing in Parts', () => {
    const g = pc(),
      own = { id: 'own', spec: 'gpu1' };
    g.inventory = [own];
    const { back, total, lines } = copyPlanOf(g);
    expect(back).toStrictEqual({ specs: [], value: 0 });
    expect(total).toBe(lines.reduce((sum, l) => sum + l.price, DELIVERY));
    copyOf(g);
    expect(g.inventory).toStrictEqual([own]);
  });

  it('is refused while no free place takes its case', () => {
    const g = pc();
    for (const place of BIG_PLACES) {
      placePc(Game.join(g.biz, { id: g.biz.nextMachineId, kind: 'pc', name: place, place: null }), place);
    }
    const layout = { caseTier: 3, boardTier: 1, parts: [] },
      offer = g.extraOffers().find((o) => o.id === 'pc2');
    expect(offer?.maxCase).toBe(1);
    expect(planOf(g, layout).why).toBe('no free place takes a Full tower');
    expect(planOf(g, { ...layout, caseTier: 1 }).why).toBeNull();
  });

  it('needs no more money than its price', () => {
    const g = pc();
    g.money = copyPlanOf(g).total;
    copyOf(g);
    expect(g.money).toBe(0);
  });

  it('takes a part from Parts before it buys one', () => {
    const g = pc(),
      before = copyPlanOf(g).total;
    expect(ssd(g)).toMatchObject({ count: 1, buy: 1, fromParts: 0 });
    g.inventory.push({ id: 'spare', spec: 'ssd1' });
    expect(ssd(g)).toMatchObject({ buy: 0, fromParts: 1, price: 0 });
    expect(copyPlanOf(g).total).toBeLessThan(before);
    copyOf(g);
    expect(g.inventory.map((i) => i.id)).not.toContain('spare');
  });

  it('is refused with the reason, and then nothing is bought', () => {
    const poor = pc(100);
    expect(copyPlanOf(poor).why).toMatch(/and you have \$100$/u);
    expect(copyMachine(poor)).toMatchObject({ ok: false });
    expect(poor.money).toBe(100);
    expect(poor.biz.machines).toHaveLength(1);
    expect(copyMachine(pc(1_000_000, true))).toMatchObject({
      ok: false,
      reason: 'New PC is for sale from level 10',
    });
  });

  it('stands at the first free place that takes its case', () => {
    const g = pc();
    expect([copyOf(g), copyOf(g)].map((x) => x.place)).toStrictEqual(['bench', 'w-low']);
  });

  it('comes from the message for the machine that it names', () => {
    const host = newHost();
    host.game = pc();
    expect(handleMessage(host, { type: 'copyMachine', machine: 1 }).map((m) => m.type)).toStrictEqual(['snapshot']);
    expect(host.business?.machines).toHaveLength(2);
  });
});

describe('a copy of a server', () => {
  it('goes into the rack, built like the first one', () => {
    const server = requireDefined(rackRig({ servers: 1 })[1], 'no server'),
      parts = server.inventory.length,
      made = copyOf(server);
    expect(made.inventory.length).toBeLessThanOrEqual(parts);
    expect(made.kind).toBe('server');
    expect(built(made)).toStrictEqual(built(server));
    expect(made.biz.site.racks.serverAt(made.id)?.rack).toBe('half');
  });
});

describe('the name of a copy', () => {
  it('counts on from a name of the player', () => {
    expect(nextName('Web box', ['Web box'])).toBe('Web box 2');
    expect(nextName('Web box 2', ['Web box', 'Web box 2', 'Web box 3'])).toBe('Web box 4');
    expect(nextName('S1', ['S1', 'S2'])).toBe('S3');
    expect(nextName('The web server under des', [])).toBe('The web server under d 2');
  });

  it('is the next one of its kind for a name of the game', () => {
    expect(copyOf(pc()).name).toBe('PC 2');
    const g = pc();
    g.name = 'Web box';
    expect(copyOf(g).name).toBe('Web box 2');
  });
});
