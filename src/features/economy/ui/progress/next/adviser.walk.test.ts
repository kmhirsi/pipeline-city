// A player who does only what the adviser says, in many states: levels, money, one or two machines, broken things, and the saves of each older format. It proves that no
// advice names a thing that he cannot have, that each button works, that the problem is then gone, and that no two screens say different things.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { LEVELS } from '@/features/economy/sim/levels';
import { fleetRig } from '@/worker/game/fleet.testkit';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import * as kit from './walk.testkit';
import { pc, undone, walk } from './walkPlayer.testkit';

const switchOff = (g: Game): void => {
  if (g.powered) {
    g.powerButton();
  }
};

const BREAKS: Record<string, (g: Game) => void> = {
  nothing: (g) => {
    g.advanceBaseTick();
  },
  off: switchOff,
  'the board cable out': (g) => {
    g.disconnectCable('atx0', true);
  },
  'the network cable out': (g) => {
    g.disconnectCable('lan');
  },
  'a fan cable out': (g) => {
    g.disconnectCable('front0');
  },
  'the processor burnt': (g) => {
    for (const d of g.board.devices.filter((x) => x.slot === 'cpu0')) {
      d.burnt = true;
    }
  },
  'no memory': (g) => {
    switchOff(g);
    for (const d of g.board.devices.filter((x) => x.slot.startsWith('dimm'))) {
      g.uninstall(d.id, true);
    }
  },
  'the breaker off': (g) => {
    g.biz.site.power.breakers.room.closed = false;
  },
  'a split by hand': (g) => {
    g.setSharing(false);
  },
};
const CASES = Object.entries(BREAKS).map(([name, broke]) => ({ name, broke }));
const MONEY = [0, 300, 5000, 200_000];

describe('the adviser, step by step', () => {
  it('what is free can be taken back', () => {
    const out = CASES.flatMap(({ broke }) =>
      LEVELS.flatMap((_, i) => {
        const g = pc(i + 1, 300);
        broke(g);
        return undone(g);
      }),
    );
    expect([...new Set(out)]).toStrictEqual([]);
  });

  it.each(CASES)('with $name: every level and purse gets advice that he can follow, and it helps', ({ broke }) => {
    const out = LEVELS.flatMap((_, i) =>
      MONEY.flatMap((money) => {
        const g = pc(i + 1, money);
        broke(g);
        return walk(g, 5).map((x) => `level ${i + 1}, $${money}: ${x}`);
      }),
    );
    expect(out).toStrictEqual([]);
  });

  it.each(CASES)('two PCs, and $name at the second one', ({ broke }) => {
    const pcs = fleetRig(['pc']),
      first = must(pcs[0], 'PC 1');
    broke(must(pcs[1], 'PC 2'));
    kit.run(kit.hostOf(first), 60);
    expect(walk(first)).toStrictEqual([]);
  });

  it('the saves of each older format', () => {
    const texts = import.meta.glob<string>('@/worker/game/fixtures/save-v*.json', {
      eager: true,
      query: '?raw',
      import: 'default',
    });
    expect(Object.keys(texts).length).toBeGreaterThan(5);
    const games = Object.values(texts).map((text) => Game.fromSave(parseSave(JSON.parse(text))));
    expect(games.flatMap((g) => walk(g))).toStrictEqual([]);
  });
});
