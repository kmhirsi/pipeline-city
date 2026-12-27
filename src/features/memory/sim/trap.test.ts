// An instruction that cannot be done (a flipped bit made it): the OS kills the job, a machine without an OS halts, nothing throws.
import { assert, describe, expect, it } from 'vitest';
import { assemble } from '../../cpu/sim/asm';
import { KERNEL_BASE } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';

const until = (g: Game, done: () => boolean, max = 4000): void => {
  for (let t = 0; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  expect(done()).toBe(true);
};
const inPhase = (g: Game, phase: string) => (): boolean => g.currentPhase() === phase;
const portEmpty = (g: Game) => (): boolean => g.pluggedKey() === null;

/** Plugs the oldest key; with `src` its program starts with that code. Returns the program's own words back into place. */
function plug(g: Game, src = ''): () => void {
  const [id] = g.trayKeyIds();
  assert.exists(id);
  expect(g.plugKey(id)).toMatchObject({ ok: true });
  const program = g.pchKey?.program;
  assert.exists(program);
  const whole = [...program];
  program.set(assemble(src).program);
  return () => {
    program.set(whole);
  };
}

interface Bad {
  name: string;
  src: string;
  /** What the log says the job did. */
  says: string;
}
const BAD: Bad[] = [
  { name: 'an illegal instruction', src: '.word 0', says: 'ran an illegal instruction at 0x1000' },
  { name: 'a misaligned load', src: 'li a0, 0x3001\n lw a1, 0(a0)', says: 'used a bad address at 0x3001' },
  {
    name: 'a store nothing answers',
    src: 'li a0, 0x7ffffff0\n sw a1, 0(a0)',
    says: 'used a bad address at 0x7ffffff0',
  },
  { name: 'an atomic on a device', src: 'li a0, 0x40000000\n amoadd a1, a1, (a0)', says: 'bad address at 0x40000000' },
  { name: 'a fill on a device', src: 'li a0, 0x40000000\n fill zero, 0(a0)', says: 'bad address at 0x40000000' },
  {
    name: 'a jump outside RAM',
    src: 'li a0, 0x7ffffff0\n jalr zero, a0, 0',
    says: 'illegal instruction at 0x7ffffff0',
  },
];

describe('a job that cannot go on under an OS', () => {
  it.each(BAD)('$name: the OS kills it, the client does not pay, the next job runs', ({ src, says }) => {
    const g = rig('ssd1', { keys: [{ template: 'cli.scan', scale: 3 }, { template: 'cli.log' }] });
    g.powerButton();
    until(g, inPhase(g, 'idle-os'));
    const { money, clientBase, avgTurnaround } = g;
    plug(g, src);
    until(g, portEmpty(g));
    expect(g.snapshot().log.map((l) => l.text)).toContainEqual(expect.stringContaining(says));
    expect(g).toMatchObject({ faults: 1, errors: 0, completed: 0, money, clientBase });
    expect(g.avgTurnaround).toBeGreaterThan(avgTurnaround);
    expect(g.jobLog.at(-1)).toMatchObject({ outcome: 'failed', payout: 0 });
    plug(g);
    until(g, portEmpty(g));
    expect(g.completed).toBe(1);
    expect(g.money).toBeGreaterThan(money);
  });
});

describe('a job that cannot go on without an OS', () => {
  it.each([...BAD, { name: 'an ecall', src: 'ecall', says: '' }])(
    '$name: the machine halts and says so, a reset runs the job again',
    ({ src }) => {
      const g = rig('ssd1', { os: false, keys: [{ template: 'cli.scan', scale: 3 }] });
      const mend = plug(g, src);
      g.powerButton();
      until(g, inPhase(g, 'error'));
      const s = g.snapshot();
      expect(s).toMatchObject({ haltReason: 'crashed', errors: 1 });
      expect(s.phaseReason).toContain('the program crashed');
      expect(s.display).toContain('MACHINE HALTED');
      mend();
      g.powerButton();
      g.powerButton();
      until(g, () => g.pluggedKey()?.done === true);
      expect(g.currentPhase()).not.toBe('error');
    },
  );
});

describe('a kernel that cannot go on', () => {
  it('crashes and reboots the machine', () => {
    const g = rig('ssd1', { keys: [{ template: 'cli.log' }] });
    g.powerButton();
    until(g, inPhase(g, 'idle-os'));
    g.machine.ram.fill(0, KERNEL_BASE, KERNEL_BASE + 0x8_00);
    until(g, () => g.errors === 1);
    until(g, inPhase(g, 'idle-os'));
    expect(g.faults).toBe(0);
  });
});
