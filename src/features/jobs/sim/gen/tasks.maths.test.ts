// The maths jobs (docs/JOBS.md "Maths"): the same line with a coprocessor as without, on every kind of CPU, and far fewer cycles with one.
import { describe, expect, it } from 'vitest';
import { Machine } from '@/core/sim';
import { createEngine } from '@/features/cpu/sim/engines';
import type * as enginesTypes from '@/features/cpu/sim/engines';
import { FpuPort } from '@/features/helper/sim/fpu';
import { MATHS_TEMPLATES } from './tasks.maths';
import { generate, runReference } from './index';

const CPUS: enginesTypes.EngineConfig[] = [
  { kind: 'unpipelined' },
  { kind: 'inorder', width: 1 },
  { kind: 'inorder', width: 2 },
  { kind: 'ooo' },
];

const SEED = 5;

function run(cpu: enginesTypes.EngineConfig, template: string, chip: boolean): { cycles: number; text: string } {
  const m = new Machine({ ramSize: 64 * 1024 });
  const fpu = new FpuPort(m.bus);
  m.addDevice(fpu);
  if (chip) {
    fpu.configure({ add: 6, mul: 8, div: 24 });
    m.clock.setRate('helper', { mul: 1, div: 1 });
  }
  const g = generate(template, SEED, chip ? { fpu: true } : {});
  const engine = createEngine(cpu);
  m.attach(engine, g.program);
  let cycles = 0;
  while (!engine.halted) {
    m.advanceBaseTick();
    if (++cycles > 400_000) {
      throw new Error('never halted');
    }
  }
  expect(m.display.text()).toBe(g.meta.expectedText);
  return { cycles, text: m.display.text() };
}

describe.each(Object.keys(MATHS_TEMPLATES))('%s', (template) => {
  it('prints the same with the coprocessor, on the reference CPU', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const soft = runReference(generate(template, seed));
      const chip = runReference(generate(template, seed, { fpu: true }));
      expect(chip.text).toBe(soft.text);
      expect(chip.steps).toBeLessThan(soft.steps / 2);
    }
  });

  it.each(CPUS)('prints the same on $kind, in less than 60 % of the time', (cpu) => {
    const soft = run(cpu, template, false),
      chip = run(cpu, template, true);
    expect(chip.text).toBe(soft.text);
    expect(chip.cycles).toBeLessThan(0.6 * soft.cycles);
  });
});
