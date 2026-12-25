import { describe, expect, it } from 'vitest';
import { boardSnap, dev, snap } from '@/core/ui/testdata';
import { machineWarnings } from './machineWarnings';

const on = (o: Parameters<typeof snap>[0] = {}) => machineWarnings(snap({ phase: 'running', powered: true, ...o }));
const brief = (o: Parameters<typeof snap>[0]) => on(o).map((w) => [w.level, w.text]);

describe('the warnings of a machine', () => {
  it('has none when all is well, and none for a PC that is just off', () => {
    expect(on()).toStrictEqual([]);
    expect(machineWarnings(snap({ noPowerReason: null }))).toStrictEqual([]);
  });

  it('names a hot part with its numbers and the fix', () => {
    const [w] = on({ devices: [dev({ kind: 'cpu', tempC: 94.2, throttle: 0.8 })] });
    expect(w).toMatchObject({
      level: 'warn',
      text: 'The processor runs hot',
      why: 'It is at 94 °C and slows down to 80% of its speed.',
    });
    expect(w?.fix).toMatch(/cooler/u);
  });

  it('puts the bad ones first', () => {
    expect(
      brief({
        devices: [dev({ id: 'a', kind: 'cpu', throttle: 0.9 }), dev({ id: 'b', kind: 'ram', burnt: true })],
        health: [{ level: 'warn', text: 'only 3 free frames: a new program may have to wait' }],
      }),
    ).toStrictEqual([
      ['bad', 'The memory is burnt out'],
      ['warn', 'The processor runs hot'],
      ['warn', 'Memory is almost full'],
    ]);
  });

  it('does not count the history of the session or a check that passes', () => {
    expect(
      brief({
        health: [
          { level: 'warn', text: '2 jobs killed by the OS this session' },
          { level: 'warn', text: '1 bit flip in memory (no ECC)' },
          { level: 'ok', text: '4 of 100 frames in use' },
        ],
      }),
    ).toStrictEqual([]);
  });

  it('warns about the regulator that holds the processor back', () => {
    expect(brief({ board: boardSnap({ vrm: { throttle: 0.9 } }) })).toStrictEqual([
      ['warn', 'The processor power runs hot'],
    ]);
  });

  it('explains a machine that stopped with its state, once', () => {
    expect(brief({ phase: 'error', postFailed: true, phaseReason: 'no memory found' })).toStrictEqual([
      ['bad', 'No memory found'],
    ]);
    expect(
      brief({ phase: 'error', phaseReason: 'CPU burnt out', devices: [dev({ kind: 'cpu', burnt: true })] }),
    ).toStrictEqual([['bad', 'The processor is burnt out']]);
    expect(machineWarnings(snap({ noPowerReason: 'The power cable is out.' }))[0]).toMatchObject({
      text: 'No power',
      why: 'The power cable is out.',
    });
  });
});
