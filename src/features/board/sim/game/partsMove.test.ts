// The radiator goes to the other side of the case: its fans, its cables, the job at work and the save.
import { assert, beforeAll, describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import { handleMessage, newHost } from '@/worker/host';
import { Game } from '@/worker/game/game';
import { fittedRadiator, mountFan } from '..';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

function put(g: Game, spec: string, slot?: string): void {
  g.money = 1e6;
  const bought = g.purchase(spec);
  assert(bought.ok);
  const done = g.install(bought.invId, slot);
  expect(done.ok ? '' : done.reason).toBe('');
}

/** A Mid tower with a liquid loop whose radiator is at the front, three fans at the front and two at the top: on, with no job. */
function looped(caseSpec = 'case2'): Game {
  const g = new Game({ seed: 2, economy: { levelGating: false, caseGating: false }, preassembled: true });
  if (g.powered) {
    g.powerButton();
  }
  if (caseSpec !== 'case0') {
    put(g, caseSpec); // (the first PC has the Mini tower)
  }
  put(g, 'cooler2');
  put(g, 'rad1', 'rad-front');
  const fan = caseSpec === 'case2' ? 'fan120' : 'fan92';
  for (const s of g.snapshot().slots.filter((x) => /^(?:front|top)/u.test(x.id))) {
    if (s.deviceId === null) {
      put(g, fan, s.id);
    }
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  expect(g.powerButton().ok).toBe(true);
  return g;
}

const side = (g: Game): string | undefined => fittedRadiator(g.board)?.side;
const run = (g: Game, ticks: number): void => {
  for (let t = 0; t < ticks; t++) {
    g.advanceBaseTick();
  }
};
const plugged = (g: Game): string[] => Object.keys(g.cables).filter((c) => g.cables[c] === true);
const reason = (r: ReturnType<Game['moveRadiator']>): string => (r.ok ? '' : r.reason);

describe('the radiator moves', () => {
  it('to the top in one restart, with every fan on its mount and every cable in', () => {
    const g = looped(),
      was = plugged(g),
      parts = g.board.devices.length,
      spares = g.inventory.length;
    expect(g.moveRadiator('top')).toStrictEqual({ ok: true, pending: false });
    expect([side(g), g.powered, g.startsIn]).toStrictEqual(['top', false, 3]);
    run(g, 3);
    expect([g.powered, g.board.devices.length, g.inventory.length]).toStrictEqual([true, parts, spares]);
    expect(plugged(g)).toStrictEqual(was);
    expect(fittedRadiator(g.board)?.mounts.map((m) => mountFan(g.board, m)?.spec)).toStrictEqual(['fan120', 'fan120']);
    expect(g.snapshot().board.loop?.side).toBe('top');
  });

  it('after the job at work, and a move back takes the waiting move out', () => {
    const g = looped();
    run(g, 400);
    const [key] = g.trayKeyIds();
    assert.exists(key);
    expect(g.plugAndBoot(key).ok).toBe(true);
    expect(g.moveRadiator('top')).toStrictEqual({ ok: true, pending: true });
    expect(g.snapshot().pendingSwaps).toMatchObject([{ side: 'top', target: 'rad-top', replacesId: null }]);
    expect([side(g), g.moveRadiator('top').ok]).toStrictEqual(['front', false]);
    expect(g.moveRadiator('front').ok).toBe(true);
    expect(g.pendingSwaps).toStrictEqual([]);
    g.moveRadiator('top');
    expect(g.hurrySwap().ok).toBe(true);
    expect([side(g), g.powered]).toStrictEqual(['top', false]);
    run(g, 3);
    expect(g.powered).toBe(true);
  });

  it('shares the restart with a new radiator, which goes to the new side', () => {
    const g = looped();
    run(g, 400);
    const [key] = g.trayKeyIds();
    assert(key !== undefined);
    g.plugAndBoot(key);
    g.moveRadiator('top');
    expect(g.buyFit({ id: 'rad2', slotId: 'rad-front' })).toStrictEqual({ ok: true });
    expect(g.pendingSwaps).toHaveLength(2);
    g.hurrySwap();
    expect([side(g), fittedRadiator(g.board)?.dev.spec]).toStrictEqual(['top', 'rad2']);
  });

  it('is in the save', () => {
    const g = looped();
    g.moveRadiator('top');
    const back = Game.fromSave(structuredClone(g.toSave()));
    expect(side(back)).toBe('top');
  });

  it('not to a side with no mounts, and says which case has them', () => {
    const g = looped('case0');
    expect(reason(g.moveRadiator('top'))).toBe(
      'The Mini tower has no fan mounts at the top. The Micro tower has them.',
    );
    expect([side(g), g.powered]).toStrictEqual(['front', true]);
    expect(reason(g.moveRadiator('front'))).toContain('already');
  });

  it('not when there is none; the page asks it by a message', () => {
    const g = new Game({ seed: 1, preassembled: true });
    expect(g.moveRadiator('front').ok).toBe(false);
    const h = newHost();
    h.game = looped();
    expect(handleMessage(h, { type: 'moveRadiator', side: 'top', machine: 1 }).map((r) => r.type)).toStrictEqual([
      'snapshot',
    ]);
  });
});
