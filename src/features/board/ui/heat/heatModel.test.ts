import { describe, expect, it } from 'vitest';
import * as games from '@/worker/game/game';
import * as models from './heatModel';

const LIMIT = { cpu: 70, ram: 75 };

/** A machine that runs, with its processor and its memory at these temperatures and the rest cool. */
function snap(cpuC: number, ramC = 30): games.Snapshot {
  const g = new games.Game({ seed: 3, sandbox: true, preassembled: true, maxed: true });
  if (!g.powered) {
    g.powerButton();
  }
  g.advanceBaseTick();
  const s = g.snapshot(),
    temps: Partial<Record<string, number>> = { cpu: cpuC, ram: ramC };
  for (const d of s.devices) {
    d.tempC = temps[d.kind] ?? 30;
  }
  return s;
}

const keyAt = (cpuC: number): string => {
  const m = models.modelOf(snap(cpuC), null);
  return models.modelKey(m);
};

const cpuTag = (): string | null => {
  const cpu = models.modelOf(snap(65), null).items.find((p) => p.kind === 'cpu');
  return cpu ? models.tagOf(cpu) : null;
};

describe('what the overlay shows of the open machine', () => {
  it('speaks of the part nearest to its limit', () => {
    expect(models.modelOf(snap(65), null).top).toMatchObject({ kind: 'cpu', limitC: LIMIT.cpu, tone: 'warn' });
    expect(models.modelOf(snap(40, 74), null).top).toMatchObject({ kind: 'ram', limitC: LIMIT.ram });
  });

  it('holds that part while another one is about as hot, and lets it go when one is hotter', () => {
    const tag = cpuTag();
    expect(models.modelOf(snap(65, 70), null).top?.kind).toBe('ram');
    expect(models.modelOf(snap(65, 70), tag).top?.kind).toBe('cpu');
    expect(models.modelOf(snap(61, 74), tag).top?.kind).toBe('ram');
  });

  it('marks the weakest step of a hot part, and points at a thing of the machine', () => {
    const m = models.modelOf(snap(65), null),
      steps = m.items.filter((p) => p.kind === 'cpu').flatMap((p) => models.stepsOf(m, p)),
      ids = m.from.board.devices.map((d) => d.id);
    expect(steps.filter((x) => x.most)).toHaveLength(1);
    expect(m.advice).not.toBeNull();
    expect(ids).toContain(m.culprit);
  });

  it('has no advice for a part that is far from its limit', () => {
    const m = models.modelOf(snap(65), null),
      cool = m.items.filter((p) => p.tone === 'ok').map((p) => models.adviceOn(m, p));
    expect(new Set(cool)).toStrictEqual(new Set([null]));
  });

  it('is the same on the screen until a whole degree changes', () => {
    expect(keyAt(50.1)).toBe(keyAt(50.2));
    expect(keyAt(50.1)).not.toBe(keyAt(52));
  });
});
