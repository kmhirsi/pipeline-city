import { assert, describe, expect, it } from 'vitest';
import type { Snapshot } from '@/worker/protocol';
import type { OsDesk } from './osdesk';
import { newMemo, screenModel } from './screenmodel';
import { job, osOf, snap } from './testutil';

const model = (over: Record<string, unknown> = {}) => screenModel(snap(over), newMemo());

/** The OS's desk for a snapshot. */
function desk(s: Snapshot, memo = newMemo()): OsDesk {
  const m = screenModel(s, memo);
  assert(m.kind === 'os', 'the OS has the screen');
  return m;
}

describe('screenModel, one screen for each state', () => {
  it('stands by while the machine is off', () => {
    expect(model({ powered: false, phase: 'off', os: null })).toStrictEqual({ kind: 'standby', waiting: false });
  });

  it('says NO SIGNAL, and why only when a pulled cable tells it', () => {
    expect(model({ monitorLive: false })).toStrictEqual({ kind: 'no-signal', hint: '' });
    const pulled = model({ monitorLive: false, cables: [{ id: 'video', connected: false }] });
    expect(pulled).toStrictEqual({ kind: 'no-signal', hint: 'CHECK THE VIDEO CABLE' });
  });

  it("gives the machine's own text to the firmware's screen, with a bar only while it loads", () => {
    const post = model({ phase: 'posting', os: null, display: 'PCH BIOS 1.0\nCPU OK' });
    expect(post).toMatchObject({ kind: 'firmware', checks: ['CPU'], progress: 0.5 });
    const halted = model({ phase: 'idle', os: null, display: 'NO BOOT MEDIA' });
    expect(halted).toMatchObject({ kind: 'firmware', title: 'NO BOOT MEDIA', progress: null });
    const failed = model({ phase: 'error', postFailed: true, os: null, display: 'POST FAILED: NO RAM' });
    expect(failed).toMatchObject({ title: 'POST FAILED', tone: 'bad', lines: ['NO RAM'] });
    const stopped = 'MACHINE HALTED\n\nBAD ADDRESS';
    const crashed = model({ phase: 'error', haltReason: 'crashed', os: null, display: stopped });
    expect(crashed).toMatchObject({ title: 'MACHINE HALTED', tone: 'bad', lines: ['BAD ADDRESS'] });
  });

  it('shows the OS come up, then its desk', () => {
    expect(model({ phase: 'booting-os' })).toStrictEqual({ kind: 'os-boot', tier: 2, name: 'QUEUE OS', progress: 0.5 });
    expect(model()).toMatchObject({ kind: 'os', status: 'RUNNING', head: 'fib' });
  });
});

/** What an idle machine's screen says with its network link in this state. */
const idleSub = (state: string, ...transfers: { dir: 'down' | 'up' }[]): string =>
  desk(snap({ phase: 'idle-os', os: osOf([]), net: { state, transfers } })).sub;

describe("the OS's desk", () => {
  it('counts the time of a program from the tick it was first seen, and forgets it when it stops', () => {
    const memo = newMemo();
    expect(desk(snap(), memo).sub).toBe('RUNNING 00:00');
    expect(desk(snap({ baseTick: 225 }), memo).sub).toBe('RUNNING 02:05');
    const idle = snap({ baseTick: 230, phase: 'idle-os', os: osOf([]) });
    expect(desk(idle, memo).head).toBe('READY');
    expect(memo.started.size).toBe(0);
  });

  it('asks for a key when it is idle, and waits for jobs when they come over the network', () => {
    expect([idleSub('no-device'), idleSub('link-up'), idleSub('saturated')]).toStrictEqual([
      'INSERT A KEY',
      'WAITING FOR A JOB',
      'WAITING FOR A JOB',
    ]);
    expect([idleSub('link-up', { dir: 'up' }), idleSub('link-up', { dir: 'down' })]).toStrictEqual([
      'WAITING FOR A JOB',
      'DOWNLOADING A JOB',
    ]);
  });

  it('names all the programs that share the CPU', () => {
    const os = osOf([job('7 fib', 'running'), job('8 sort', 'running')], 3),
      m = desk(snap({ os }));
    expect([m.head, m.sub]).toStrictEqual(['2 JOBS', 'fib   sort']);
  });

  it('lists what waits in its order, the results last, and asks for no key: a result goes out by itself', () => {
    const queue = [job('9 sort', 'queued', 1), job('5 hash', 'result', -1), job('6 crc', 'queued', 0)],
      s = snap({ os: osOf(queue) }),
      m = desk(s);
    expect(m.waiting.map((w) => `${w.label} ${w.state}`)).toStrictEqual(['crc NEXT', 'sort +1', 'hash DONE']);
    expect(m.prompt).toBeNull();
  });

  it('says what it does with a key, and when it is done', () => {
    const plugged = { id: 4, label: '#4 dot' };
    expect(desk(snap({ phase: 'ingesting', plugged })).status).toBe('READING');
    expect(desk(snap({ phase: 'flashing', plugged })).sub).toBe('WRITING RESULT');
    const done = desk(snap({ plugged, keyActivity: 'done' }));
    expect(done.prompt).toStrictEqual({ text: 'KEY #4 dot DONE', tone: 'ok' });
  });

  it('warns when the queue is full', () => {
    const jobs = [1, 2, 3, 4].map((k) => job(`${k} j${k}`, 'queued', k)),
      s = snap({ os: osOf(jobs) }),
      queue = desk(s).facts.find((f) => f.label === 'QUEUE');
    expect(queue).toStrictEqual({ label: 'QUEUE', text: '4/4', tone: 'warn' });
  });

  it('holds the memory in the steps of its page map', () => {
    const ram = {
        bytes: 1000,
        regions: [
          { lo: 0, hi: 100, kind: 'os', name: 'kernel' },
          { lo: 100, hi: 400, kind: 'prog', name: 'fib', owner: 7 },
        ],
      },
      { memory } = desk(snap({ ram }));
    expect(memory.sys).toBeCloseTo(0.1, 1);
    expect(memory.used).toBeCloseTo(0.3, 1);
    expect(Number.isInteger(memory.used * 96)).toBe(true);
  });
});
