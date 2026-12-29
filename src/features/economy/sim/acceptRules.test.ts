import { beforeEach, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { shop } from '@/features/business/sim/testkit';
import { dataDrive, refusal } from '@/features/storage/sim/drives.testkit';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import { newAcceptBook } from './acceptBook';

type Offer = Game['contractOffers'][number];

const QUIET = { baseDemandPerTick: 0, startQueue: [] };

/** A PC of level 6 whose OS stores files, on the network, without other clients. */
function quiet(): Game {
  const g = shop(6, { seed: 5, economy: QUIET });
  dataDrive(g);
  g.biz.lvl = 8;
  g.contractOffers = [];
  g.dex['cloud.archive'] = { seen: 1, runs: 1, best: 1 };
  return g;
}

function offer(g: Game, over: Partial<Offer> = {}): Offer {
  const o: Offer = {
    id: g.nextContractId++,
    offeredAt: g.baseTick,
    expiresAt: g.baseTick + 1e5,
    kind: 'cloud.archive',
    client: 'Acme Archives',
    seed: 5,
    blocks: 8,
    duration: 1e5,
    readEvery: 300,
    readDeadline: 90,
    readTicks: 8,
    minDriveTier: 0,
    levelPay: 1,
    maxMisses: 3,
    ...over,
  };
  g.contractOffers.push(o);
  return o;
}

const ticks = (g: Game, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.advanceBaseTick();
  }
};
const lastLine = (g: Game) => must(g.biz.accept.log[0], 'a line in the log');
/** The rules of the game after its save is loaded. */
const loaded = (save: ReturnType<Game['toSave']>) => {
  const back = Game.fromSave(parseSave(save));
  return back.biz.accept;
};

/** A job of the log that ran from 100. */
const ENTRY: Game['jobLog'][number] = {
  id: 1,
  type: 'loan',
  scale: 1,
  outcome: 'done',
  arrival: 0,
  start: 100,
  ran: 100,
  finish: 130,
  end: 130,
  deadline: 900,
  payout: 1,
  late: false,
  attempts: 1,
  os: 1,
};

describe('accept for me: data', () => {
  let g: Game;
  beforeEach(() => {
    g = quiet();
  });
  const on = (set: Parameters<Game['setAcceptRule']>[1] = {}): void => {
    expect(refusal(g.setAcceptRule('cloud.archive', { on: true, ...set }))).toBe('');
  };

  it('is off at first, and opens after the first good contract of the kind', () => {
    offer(g);
    ticks(g, 40);
    expect(g.contracts).toHaveLength(0);
    expect(g.toSave().accept).toBeUndefined();
    expect(refusal(g.setAcceptRule('cloud.hot', { on: true }))).toMatch(/yourself first/u);
    expect(g.rulesSnap().known).toStrictEqual({ 'cloud.archive': true, 'cloud.hot': false, batch: false });
  });

  it('takes what fits, writes it down, and stops at the most at once', () => {
    on({ most: 2 });
    for (let k = 0; k < 3; k++) {
      offer(g);
    }
    ticks(g, 40);
    expect(g.contracts.map((c) => c.auto)).toStrictEqual([true, true]);
    const { log } = g.biz.accept;
    expect(log.filter((l) => l.took)).toHaveLength(2);
    expect(log.find((l) => !l.took)?.text).toMatch(/2 of these run already/u);
    ticks(g, 60);
    expect(g.biz.accept.log).toHaveLength(3); // (the same reason again is no new line)
  });

  it('says why it leaves one: the pay, the room, the time, a contract near its end', () => {
    on({ least: 1e6 });
    offer(g);
    ticks(g, 20);
    expect(lastLine(g).text).toMatch(/your least is/u);
    on({ least: 0 });
    g.contractOffers = [];
    offer(g, { readTicks: 95 });
    ticks(g, 20);
    expect(lastLine(g).text).toMatch(/too late/u);
    g.contractOffers = [];
    const disk = must([...g.disks.values()].at(-1), 'the drive');
    offer(g, { blocks: disk.fs.freeBlocks() - 1 });
    ticks(g, 20);
    expect(lastLine(g).text).toMatch(/quarter/u);
    g.contractOffers = [];
    offer(g);
    ticks(g, 20);
    expect(g.contracts).toHaveLength(1);
    Object.assign(must(g.contracts[0], 'a contract'), { missed: 3 });
    offer(g);
    ticks(g, 20);
    expect(lastLine(g).text).toMatch(/one miss from its end/u);
  });

  it('a contract that it took and that breaks switches it off, with the reason', () => {
    on();
    offer(g);
    ticks(g, 20);
    g.settleContract(must(g.contracts[0], 'a contract'), 'breached');
    const rule = g.biz.accept.rules['cloud.archive'];
    expect(rule.on).toBe(false);
    expect(rule.off).toMatch(/reads missed/u);
    on();
    expect(g.biz.accept.rules['cloud.archive'].off).toBeUndefined();
  });

  it('the rules and the log are in the save; a damaged rule is refused', () => {
    on({ least: 2, most: 4 });
    offer(g);
    ticks(g, 20);
    expect(loaded(g.toSave())).toStrictEqual(g.biz.accept);
    const bad = g.toSave();
    must(bad.accept, 'the rules').rules.batch.most = 7;
    expect(() => parseSave(bad)).toThrow(/accept\.rules\.batch/u);
    const old = g.toSave();
    delete old.accept;
    expect(loaded(old)).toStrictEqual(newAcceptBook());
  });

  it('refuses numbers out of range', () => {
    expect(g.setAcceptRule('cloud.archive', { least: -1 }).ok).toBe(false);
    expect(g.setAcceptRule('cloud.archive', { most: 0 }).ok).toBe(false);
    expect(g.setAcceptRule('batch', { most: 40 }).ok).toBe(false);
  });
});

describe('accept for me: batches', () => {
  let g: Game;
  beforeEach(() => {
    g = quiet();
    g.biz.accept.met = true;
    g.setAcceptRule('batch', { on: true });
  });
  const batch = () =>
    must(
      g.ordersSnap()?.offers.find((o) => o.limit === null),
      'a batch',
    );
  /** The last job of the batch's kind ran for so long. */
  const ran = (run: number): void => {
    g.jobLog.push({ ...ENTRY, type: batch().kind, finish: 100 + run, end: 100 + run });
  };

  it('takes no batch of a speed that is not known, or that would be missed by the last one', () => {
    ticks(g, 20);
    expect(g.orders.active).toBeNull();
    expect(lastLine(g).text).toMatch(/speed is not known/u);
    ran(Math.ceil((batch().duration / batch().count) * 2));
    ticks(g, 20);
    expect(g.orders.active).toBeNull();
    expect(lastLine(g).text).toMatch(/busy, your most is 90%/u);
  });

  it('takes none while jobs wait so long that it would end too late', () => {
    ran(5);
    must(g.jobLog.at(-1), 'the job').arrival = -4000;
    ticks(g, 20);
    expect(g.orders.active).toBeNull();
    expect(lastLine(g).text).toMatch(/wait too long/u);
  });

  it('takes one that fits, never a rush, and goes off when it is missed', () => {
    ran(5);
    ticks(g, 20);
    expect(g.orders.active).toMatchObject({ auto: true, limit: null });
    must(g.orders.active, 'the order').endsAt = g.baseTick;
    ticks(g, 40);
    expect(g.orders.ended[0]).toMatchObject({ how: 'missed' });
    const { batch: rule } = g.biz.accept.rules;
    expect(rule.on).toBe(false);
    expect(rule.off).toMatch(/time is over/u);
    expect(g.orders.active).toBeNull();
  });
});
