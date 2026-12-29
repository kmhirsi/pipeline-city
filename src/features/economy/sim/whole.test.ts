import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../board/sim/requireDefined';
import { Game } from '@/worker/game/game';
import { rackRig, sharedRig } from '@/worker/game/rack.testkit';
import { netRig } from '@/worker/game/testkit';
import { handleMessage, newHost } from '@/worker/host';
import { offerPrice, SELL_RATE } from './economyCatalog';
import { copyMachine } from './copyMachine';
import { DELIVERY, RACK_OFFERS, SECOND_PC } from './machineOffers';
import { rackWorth, sellMachine, sellRack, worthOf } from './whole';

/** Two PCs that are alike, the second one in view and with the web clients. */
const twoPcs = (): { first: Game; second: Game } => {
  const first = netRig('ssd1');
  first.money = 1_000_000;
  copyMachine(first);
  const second = requireDefined(first.biz.machines[1], 'no copy');
  second.setPort('web');
  return { first, second };
};

/** What a save keeps, with the parts by their number: their ids can change. */
function kept(g: Game): Record<string, unknown> {
  const { inventory, ...rest } = g.toSave();
  return { ...rest, parts: inventory.length };
}

const price = (specs: readonly string[]): number => specs.reduce((n, x) => n + (offerPrice(x) ?? 0), 0);

/** What a player gets back who buys an offer of a rack or a server and sells it in pieces at once, as a share of its price. */
function backOf(id: string): number {
  const offer = requireDefined(
      RACK_OFFERS.find((o) => o.id === id),
      'no offer',
    ),
    g = netRig('ssd1');
  g.cfg.levelGating = false;
  if (offer.brings.rack !== true) {
    g.biz.site.racks.place('full');
  } else if (offer.first === false) {
    g.biz.site.racks.place('half');
  }
  const stood = g.biz.site.racks.list.length;
  g.deliverRack(offer.id);
  const servers = g.biz.machines.slice(1).map((m) => worthOf(m).shell),
    frames = g.biz.site.racks.list.slice(stood).map((r) => rackWorth(g, r)),
    parts = SELL_RATE * price(offer.kit);
  return [...servers, ...frames, parts].reduce((n, x) => n + x, 0) / offer.price;
}

describe('a whole PC is sold', () => {
  it('pays for the case, the board and the parts, and leaves the room', () => {
    const { first, second } = twoPcs(),
      { shell, parts } = worthOf(second),
      { money } = first,
      waits = first.inventory.length;
    expect(sellMachine(second, false)).toStrictEqual({ ok: true, money: shell + parts });
    expect(first.money).toBe(money + shell + parts);
    expect(first.inventory).toHaveLength(waits);
    expect(first.biz.machines).toStrictEqual([first]);
    expect(first.biz.inView).toBe(first);
    expect(first.biz.serverFor('web')).toBe(first);
  });

  it('gives the parts to Parts when the player keeps them, and pays for the rest', () => {
    const { first, second } = twoPcs(),
      { shell, count } = worthOf(second),
      waits = first.inventory.length;
    expect(sellMachine(second, true)).toStrictEqual({ ok: true, money: shell });
    expect(first.inventory).toHaveLength(waits + count);
    expect(first.inventory.map((i) => i.spec)).toContain('ssd1');
  });

  it.each([true, false])('comes back as it was, on and with its clients (parts kept: %s)', (keep) => {
    const { first, second } = twoPcs();
    second.powerButton();
    const { parts } = kept(first),
      { money } = first;
    sellMachine(second, keep);
    first.advanceBaseTick();
    expect(first.dealSnap().deal).toMatchObject({ kind: 'sell', name: 'PC 2', whole: true });
    const now = first.money;
    expect(first.undoDeal()).toStrictEqual({ ok: true });
    expect(first.biz.machines).toStrictEqual([first, second]);
    expect(second.powered).toBe(true);
    expect(first.biz.serverFor('web')).toBe(second);
    expect(now - first.money).toBeGreaterThan(0);
    expect(money - first.money).toBe(0);
    expect(kept(first)).toMatchObject({ parts });
  });

  it('cannot come back once one of its parts is in use', () => {
    const { first, second } = twoPcs();
    sellMachine(second, true);
    first.inventory.pop();
    expect(first.undoDeal().ok).toBe(false);
  });

  it('gives the jobs on it back to the clients', () => {
    const { first, second } = twoPcs();
    first.enqueue({ template: 'cli.log' });
    const job = requireDefined(first.tray.waiting()[0], 'no job');
    second.spool = [job];
    first.tray.take(job.id);
    sellMachine(second, false);
    expect(second.spool).toHaveLength(0);
    expect(first.offersQ.waiting().map((k) => k.id)).toContain(job.id);
  });

  it('can be loaded after the sale, and the next PC takes its number', () => {
    const { first, second } = twoPcs();
    sellMachine(second, false);
    const again = Game.fromSave(first.toSave());
    expect(again.biz.machines).toHaveLength(1);
    copyMachine(first);
    expect(first.biz.machines.map((m) => m.name)).toStrictEqual(['PC 1', 'PC 2']);
    expect(first.biz.machines[1]?.id).toBe(3);
  });

  it('is refused for the first PC and for the one with the load balancer, and nothing changes', () => {
    const { first, host } = sharedRig();
    expect(worthOf(first).stays).toMatch(/first PC/u);
    expect(worthOf(host).stays).toMatch(/load balancer/u);
    expect(sellMachine(first, false).ok).toBe(false);
    expect(sellMachine(host, false).ok).toBe(false);
    expect(host.powered).toBe(true);
  });

  it('is worth less than it cost, whole or in pieces', () => {
    const pc = netRig('ssd1');
    pc.money = 1_000_000;
    pc.purchase(SECOND_PC.id);
    const { shell, parts } = worthOf(requireDefined(pc.biz.machines[1], 'no PC'));
    // (the parts bring 80 % and the delivery nothing: no money comes from buying and selling)
    expect(shell + parts).toBeLessThanOrEqual(SELL_RATE * (SECOND_PC.price - DELIVERY));
  });

  it.each(RACK_OFFERS.map((o) => o.id))('%s in pieces brings most of its price, never more', (id) => {
    const share = backOf(id);
    expect(share).toBeLessThan(0.97);
    expect(share).toBeGreaterThan(0.4);
  });
});

describe('a server or a rack is sold', () => {
  it('a server leaves its units, and its group goes on without it', () => {
    const { first, fleet } = sharedRig(),
      last = requireDefined(fleet.at(-1), 'no server'),
      at = first.biz.site.racks.serverAt(last.id);
    expect(sellMachine(last, false).ok).toBe(true);
    expect(first.biz.site.racks.gearOf('half').some((x) => x.machine === last.id)).toBe(false);
    expect(first.biz.room.balancer.groups).toStrictEqual({});
    expect(first.undoDeal().ok).toBe(true);
    expect(first.biz.site.racks.serverAt(last.id)).toStrictEqual(at);
    expect(first.biz.room.balancer.groups.web).toHaveLength(2);
  });

  it('a rack goes with its gear and its servers, and all of it comes back', () => {
    const [first, a, b] = rackRig({ servers: 2 }),
      g = requireDefined(first, 'no PC'),
      { racks, power } = g.biz.site;
    g.rackAdd('battery', { rack: 'half' });
    const battery = power.battery('half'),
      gear = racks.gearOf('half').length,
      { money } = g;
    expect(sellRack(g.biz, 'half', false).ok).toBe(true);
    expect([racks.list.length, g.biz.machines.length, power.batteries.size]).toStrictEqual([0, 1, 0]);
    expect(() => Game.fromSave(g.toSave())).not.toThrow();
    g.advanceBaseTick();
    expect(g.undoDeal().ok).toBe(true);
    expect(g.biz.machines).toStrictEqual([g, a, b]);
    expect(racks.gearOf('half')).toHaveLength(gear);
    expect(power.battery('half')).toBe(battery);
    expect(g.money).toBe(money);
  });

  it('comes from the message, which names the rack or the machine', () => {
    const host = newHost(),
      [first] = rackRig({ servers: 1 });
    host.game = requireDefined(first, 'no PC');
    expect(handleMessage(host, { type: 'sellWhole', rack: 'half', keep: true }).map((m) => m.type)).toStrictEqual([
      'snapshot',
    ]);
    expect(host.business?.machines).toHaveLength(1);
    expect(handleMessage(host, { type: 'sellWhole', keep: true })[0]).toMatchObject({ type: 'error' });
  });
});
