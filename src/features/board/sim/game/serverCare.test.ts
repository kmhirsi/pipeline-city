// The parts of a server wear out one at a time, with a long warning, and the server goes on (serverWear.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import {
  dataServer,
  hold,
  inSlot,
  mustMake,
  push,
  pushFormatted,
  rebuilt,
  refusal,
  untilUp,
} from '@/features/storage/sim/drives.testkit';
import type { Game } from '@/worker/game/game';
import { bareServer, ticks } from '@/worker/game/server.testkit';
import { deviceSpec } from '..';
import { WARN_TICKS } from '../serverWear';

const HOUR = 3600;

/** Lets only the wear go on for `n` ticks of a server that runs. */
function age(g: Game, n: number): void {
  for (let i = 0; i < n; i++) {
    g.careTick();
  }
}

const wornParts = (g: Game): Game['board']['devices'] => g.board.devices.filter((d) => d.worn !== undefined);

/** The kinds of the next `n` parts that start to wear out; each is mended at once. */
function nextKinds(g: Game, n: number): string[] {
  return Array.from({ length: n }, () => {
    g.wear = { left: 1, rng: g.wear?.rng ?? 1 };
    g.careTick();
    const [d] = wornParts(g);
    delete d?.worn;
    return d ? deviceSpec(d).kind : 'none';
  });
}

let g: Game;
beforeEach(() => {
  g = dataServer();
});

describe('the rate', () => {
  it('the first server shows its first sign after 40 to 55 minutes of play, the ones after it never in the first hour', () => {
    const next = bareServer();
    next.biz.first.wear = { left: 1, rng: 1 }; // (another machine has its clock already)
    age(g, 9600 - 1);
    age(next, 4 * HOUR - 1);
    expect(wornParts(g)).toHaveLength(0);
    expect(wornParts(next)).toHaveLength(0);
    age(g, 3602);
    expect(wornParts(g)).toHaveLength(1);
  });

  it('takes all four kinds', () => {
    expect(new Set(nextKinds(g, 60))).toStrictEqual(new Set(['fan', 'psu', 'storage', 'ram']));
  });

  it('leaves a PC and a server that is off alone', () => {
    const off = bareServer();
    ticks(off, 5);
    expect(off.wear).toBeNull();
    expect(off.biz.first.wear).toBeNull();
    expect(off.biz.first.careTick()).toBeNull();
  });
});

describe('a part that wears out', () => {
  it('a fan moves less and less air, then it is dead, and a new one goes in while the server runs', () => {
    const fan = inSlot(g, 'fan-bay2');
    fan.worn = 0;
    age(g, WARN_TICKS / 2);
    ticks(g, 1);
    expect(fan.worn).toBeCloseTo(0.5, 2);
    expect(g.snapshot().devices.find((d) => d.id === fan.id)?.sign).toContain('25% too slow');
    age(g, WARN_TICKS / 2 + 2);
    expect(fan.burnt).toBe(true);
    ticks(g, 2);
    expect(g.osUp()).toBe(true);
    const shelf = g.inventory.length;
    expect(refusal(g.uninstall(fan.id))).toBe('');
    expect(g.inventory).toHaveLength(shelf); // (a worn part is thrown away)
    push(g, 'fan-bay2', 'fan80s');
    expect(wornParts(g)).toHaveLength(0);
  });

  it('a drive gets bad blocks where no data is, before it dies', () => {
    const id = pushFormatted(g, 'drive-bay3');
    hold(g, id);
    inSlot(g, 'drive-bay3').worn = 0;
    age(g, WARN_TICKS - 10);
    const disk = g.disks.get(id);
    expect(disk?.badGroups).toBe(4);
    expect(disk?.fs.lostBlocks()).toBe(0);
    expect(g.contracts).toHaveLength(1);
    age(g, 10);
    ticks(g, 2);
    expect(g.contracts).toHaveLength(0);
  });

  it('a memory stick has more and more corrected errors, and its end starts the server again without it', () => {
    inSlot(g, 'dimm0').worn = 0;
    age(g, WARN_TICKS / 2);
    expect(g.eccCorrected).toBe(30);
    age(g, WARN_TICKS / 2 - 2);
    ticks(g, 5);
    expect(inSlot(g, 'dimm0').burnt).toBe(true);
    expect(g.osUp()).toBe(false);
    untilUp(g);
    expect(g.osUp()).toBe(true);
  });

  it('no drive starts to fail while a set has no protection', () => {
    push(g, 'drive-bay1');
    mustMake(g, { kind: 'mirror', bays: ['drive-bay0', 'drive-bay1'] });
    expect(nextKinds(g, 60)).not.toContain('storage');
    rebuilt(g);
    expect(nextKinds(g, 60)).toContain('storage');
  });
});

describe('the sandbox switch', () => {
  it('is refused in a campaign', () => {
    const { id } = inSlot(g, 'fan-bay0');
    expect(refusal(g.failPart(id, 'dead'))).toContain('sandbox');
  });

  it('warns, ends and mends a part', () => {
    Object.assign(g.biz, { sandbox: true });
    const psu = inSlot(g, 'psu-bay0');
    expect(refusal(g.failPart(psu.id, 'warn'))).toBe('');
    expect(g.snapshot().devices.find((d) => d.id === psu.id)?.sign).toContain('75 mV of the 120 mV');
    g.failPart(psu.id, 'dead');
    ticks(g, 2);
    expect(psu.burnt).toBe(true);
    expect(g.powered).toBe(true);
    g.failPart(psu.id, 'ok');
    expect([psu.burnt, psu.worn]).toStrictEqual([undefined, undefined]);
    const cpu = inSlot(g, 'socket-s0');
    expect(refusal(g.failPart(cpu.id, 'dead'))).toContain('only the drives');
  });
});
