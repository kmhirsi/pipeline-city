// The v5 -> v6 step (saveMonitor.ts): the monitors the player owned leave the save, paid back, and the desk's own monitor stands there.
import { describe, expect, it } from 'vitest';
import { builtInMonitor, MONITOR_ID } from '@/features/board/sim/deskmonitor';
import { Game } from './game';
import { parseSave } from './save';

/** A monitor of a version 5 save on the desk: its spec, and whether it burnt. */
interface Fitted {
  spec: string;
  burnt?: boolean;
}

interface Old {
  fitted?: Fitted;
  spares?: string[];
  /** Whether the monitor's cord was in the wall. */
  cord?: boolean;
  /** Whether both cords had been in at some time. */
  mains?: boolean;
}

/** Above what a save keeps of its old money, a sale of $2,000 brings it here (saveMoney.ts). */
const MONEY = 100,
  KEPT = 600;

/** A version 5 save of an assembled machine, with the monitors as `o` says (none fitted without `fitted`). */
function v5({ fitted, spares = [], cord = true, mains = true }: Old): unknown {
  const s = new Game({ seed: 2, preassembled: true }).toSave();
  return structuredClone({
    ...s,
    version: 5,
    money: MONEY,
    board: {
      ...s.board,
      devices: [
        ...s.board.devices.filter((d) => d.id !== MONITOR_ID),
        ...(fitted ? [{ id: 'dev90', slot: 'display0', clock: 1, ...fitted }] : []),
      ],
    },
    inventory: spares.map((spec, i) => ({ id: `inv${90 + i}`, spec })),
    cables: { ...s.cables, monmains: cord },
    progress: { ...s.progress, monitorInstalled: fitted !== undefined, mainsConnected: mains },
  });
}

/** The monitors of a loaded game: on the desk and in the inventory. */
const monitorsOf = (g: Game) => ({
  desk: g.board.devices.filter((d) => d.slot === 'display0'),
  spares: g.snapshot().inventory.filter((i) => i.kind === 'display'),
});

const parts = (g: Game): string[] => g.board.devices.map((d) => `${d.spec}@${d.slot}`).toSorted();

const ONLY_THE_DESK_S = { desk: [builtInMonitor()], spares: [] };

describe('the monitors of an old save', () => {
  it.each([
    ['the text monitor of the start', { fitted: { spec: 'display0' } }, MONEY],
    ['no monitor', {}, MONEY],
    ['a burnt text monitor', { fitted: { spec: 'display0', burnt: true } }, MONEY],
    ['a burnt graphics monitor', { fitted: { spec: 'display1', burnt: true } }, MONEY],
    ['a bought graphics monitor', { fitted: { spec: 'display1' } }, KEPT],
    ['a spare text monitor', { spares: ['display0'] }, MONEY + 8],
    ['spares only', { spares: ['display0', 'display1'] }, KEPT],
  ] satisfies [string, Old, number][])('%s: the desk has its own one, and the sale is paid', (_name, old, money) => {
    const g = Game.fromSave(v5(old));
    expect(monitorsOf(g)).toStrictEqual(ONLY_THE_DESK_S);
    expect(g.money).toBe(money);
  });

  it('leaves the rest of the machine and of the inventory as it was', () => {
    const before = new Game({ seed: 2, preassembled: true }),
      g = Game.fromSave(v5({ fitted: { spec: 'display0' }, spares: ['ram1', 'display1'] }));
    expect(parts(g)).toStrictEqual(parts(before));
    expect(g.snapshot().inventory.map((i) => i.spec)).toStrictEqual(['ram1']);
  });

  it('a cord out of the wall is no cable any more: the machine starts, and the milestone it held back is reached', () => {
    const old = v5({ fitted: { spec: 'display0' }, cord: false, mains: false }),
      save = parseSave(old);
    expect(save.cables).not.toHaveProperty('monmains');
    expect(save.progress).not.toHaveProperty('monitorInstalled');
    expect(save.progress.mainsConnected).toBe(true);
    const g = Game.fromSave(old);
    expect(g.snapshot().cables.map((c) => c.id)).not.toContain('monmains');
    expect(g.powerButton()).toStrictEqual({ ok: true, powered: true });
    expect(g.monitorLive()).toBe(true);
  });

  it('the game it gives saves and loads as itself', () => {
    const g = Game.fromSave(v5({ fitted: { spec: 'display1' }, spares: ['display0'] })),
      again = Game.fromSave(structuredClone(g.toSave()));
    expect(again.toSave()).toStrictEqual(g.toSave());
    expect(again.money).toBe(KEPT);
  });
});
