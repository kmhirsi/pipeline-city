// The machine the helper slot's tests run on (choice.test.ts, saved.test.ts).
import { Game } from '@/worker/game/game';
import { fanSlots } from '@/features/board/sim';

export type Helper = 'cache1' | 'fpu1' | null;

/** A level 7 machine: a 2-wide CPU, two sticks of DDR3, a SATA SSD and the first OS. */
export function machine(helper: Helper): Game {
  const g = new Game({
    seed: 11,
    sandbox: true,
    preassembled: true,
    economy: { baseDemandPerTick: 0, startQueue: [] },
  });
  const put = (id: string): void => {
    const b = g.purchase(id);
    if (!b.ok) {
      throw new Error(`${id}: ${b.reason}`);
    }
    if (b.invId !== undefined && b.invId !== '') {
      const r = g.install(b.invId);
      if (!r.ok) {
        throw new Error(`${id}: ${r.reason}`);
      }
    }
  };
  for (const d of g.board.devices.filter((x) => x.spec === 'ram0')) {
    g.uninstall(d.id);
  }
  for (const id of ['case2', 'board2', 'psu2', 'cpu2', 'cooler1', 'ram1b', 'ram1b', 'ssd1', 'os1']) {
    put(id);
  }
  if (helper !== null) {
    put(helper);
  }
  for (const s of fanSlots(g.board)) {
    if (s.size === 120 && !g.board.devices.some((d) => d.slot === s.id)) {
      put('fan120');
    }
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  const on = g.powerButton();
  if (!on.ok) {
    throw new Error(on.reason);
  }
  return g;
}

/** Runs until the OS has nothing to do. */
export function boot(g: Game): void {
  for (let i = 0; i < 4000 && g.currentPhase() !== 'idle-os'; i++) {
    g.advanceBaseTick();
  }
}

/** Sends one job, plugs its key and waits for the result: the base ticks it took. */
export function ticksOf(g: Game, template: string, scale: number): number {
  const before = g.completed;
  let ticks = 0;
  g.enqueue({ template, scale });
  const [key] = g.trayKeyIds();
  if (key !== undefined && !g.plugged) {
    g.plugKey(key);
  }
  while (g.completed === before) {
    g.advanceBaseTick();
    if (++ticks > 20_000) {
      throw new Error(`${template} never finished`);
    }
  }
  return ticks;
}
