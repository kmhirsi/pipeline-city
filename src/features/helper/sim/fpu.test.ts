import { describe, expect, it } from 'vitest';
import { Machine } from '@/core/sim';
import { FPU_BASE, FPU_REG, FpuOp, FpuStatus } from '@/core/sim/memmap';
import { FpuPort, bitsOf, numberOf } from './fpu';

function chip() {
  const m = new Machine();
  const f = new FpuPort(m.bus);
  m.addDevice(f);
  f.configure({ add: 6, mul: 8, div: 24 });
  const put = (reg: number, v: number): void => {
    for (let k = 0; k < 4; k++) {
      f.write(reg + k, (v >>> (8 * k)) & 0xff);
    }
  };
  const get = (reg: number): number => {
    let v = 0;
    for (let k = 0; k < 4; k++) {
      v |= f.read(reg + k) << (8 * k);
    }
    return v >>> 0;
  };
  return { m, f, put, get };
}

describe('the maths coprocessor', () => {
  it('takes two numbers off its stack and leaves the answer', () => {
    const { f, put, get } = chip();
    put(FPU_REG.PUSH, bitsOf(10));
    put(FPU_REG.PUSH_INT, 4);
    put(FPU_REG.CMD, FpuOp.Div);
    expect(f.view()).toMatchObject({ stack: [2.5], op: 'div', left: 24 });
    expect(numberOf(get(FPU_REG.POP))).toBe(2.5);
    expect(f.view()?.stack).toStrictEqual([]);
  });

  it('holds the CPU for exactly the cycles the operation has left', () => {
    const { m, f, put, get } = chip();
    put(FPU_REG.PUSH_INT, 2);
    put(FPU_REG.PUSH_INT, 3);
    m.bus.stallCycles = 0;
    put(FPU_REG.CMD, FpuOp.Mul);
    expect(m.bus.stallCycles).toBe(0);
    f.tick();
    f.tick();
    expect(get(FPU_REG.POP_INT)).toBe(6);
    expect(m.bus.stallCycles).toBe(6);
  });

  it('says that it is busy, without a wait', () => {
    const { m, f, put, get } = chip();
    put(FPU_REG.PUSH_INT, 1);
    put(FPU_REG.PUSH_INT, 1);
    put(FPU_REG.CMD, FpuOp.Add);
    expect(get(FPU_REG.STATUS) & FpuStatus.Busy).toBe(FpuStatus.Busy);
    for (let i = 0; i < 6; i++) {
      f.tick();
    }
    expect(get(FPU_REG.STATUS)).toBe(FpuStatus.Present | (1 << 8));
    expect(m.bus.stallCycles).toBe(0);
    expect(f.takeLoad()).toBe(1);
  });

  it('flags an empty stack and a full one, and Init clears both', () => {
    const { put, get } = chip();
    get(FPU_REG.POP);
    expect(get(FPU_REG.STATUS) & FpuStatus.Error).toBe(FpuStatus.Error);
    put(FPU_REG.CMD, FpuOp.Init);
    expect(get(FPU_REG.STATUS)).toBe(FpuStatus.Present);
    for (let i = 0; i < 9; i++) {
      put(FPU_REG.PUSH_INT, i);
    }
    expect(get(FPU_REG.STATUS) & FpuStatus.Error).toBe(FpuStatus.Error);
  });

  it('flags a command it does not know and leaves the numbers', () => {
    const { f, put, get } = chip();
    put(FPU_REG.PUSH_INT, 7);
    put(FPU_REG.CMD, 99);
    expect(get(FPU_REG.STATUS)).toBe(FpuStatus.Present | FpuStatus.Error | (1 << 8));
    expect(f.view()).toMatchObject({ stack: [7], op: null });
  });

  it('is not there without a chip: a store goes nowhere, a load reads 0 and nobody waits', () => {
    const { m, f, put, get } = chip();
    f.configure(null);
    put(FPU_REG.PUSH_INT, 3);
    put(FPU_REG.CMD, FpuOp.Add);
    expect(get(FPU_REG.POP)).toBe(0);
    expect(get(FPU_REG.STATUS)).toBe(0);
    expect(m.bus.answers(FPU_BASE, 4)).toBe(true);
    expect(m.bus.stallCycles).toBe(0);
    expect(f.view()).toBeNull();
    expect(f.base).toBe(FPU_BASE);
  });
});
