// The machine in view on the page: what the sim says, and where a command goes. No DOM: the worker is a stand-in.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { FromSim, ToSim } from '@/worker/protocol';
import { booted } from './boot';
import { selected } from './hover';
import * as view from './machinesView';
import { powerButton, setSpeed, startSim } from './store';

/** A stand-in for the sim's worker: it keeps what it is sent, and the test speaks for it. */
class FakeWorker {
  static last: FakeWorker;
  sent: ToSim[] = [];
  onmessage: ((e: { data: FromSim }) => void) | null = null;
  onerror: unknown = null;
  terminate = vi.fn<() => void>();
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(m: ToSim): void {
    this.sent.push(m);
  }
}

/** The sim sends a snapshot of this machine, one of so many. */
const shows = (id: number, count: number): void => {
  const machines = Array.from({ length: count }, (_, i) => machineAccount({ id: i + 1 }));
  FakeWorker.last.onmessage?.({
    data: { type: 'snapshot', snapshot: snap(), machine: id, machines },
  });
};

describe('the machine in view', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // (a running game saves on a timer)
    vi.stubGlobal('Worker', FakeWorker);
    booted.value = true;
    startSim(null);
  });
  afterEach(() => {
    selected.value = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is the first PC of a new game, and a command names no machine', () => {
    shows(1, 1);
    powerButton();
    expect(view.inView.value).toBe(1);
    expect(view.several.value).toBe(false);
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'powerButton' });
  });

  it('changes with the snapshot, not with the click', () => {
    shows(1, 2);
    view.focusMachine(2);
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'focus', machine: 2 });
    expect(view.nameInView.value).toBe('PC 1');
    shows(2, 2);
    expect(view.nameInView.value).toBe('PC 2');
  });

  it('goes round with "next machine", and stays with one machine', () => {
    shows(1, 1);
    const before = FakeWorker.last.sent.length;
    view.nextMachine();
    expect(FakeWorker.last.sent).toHaveLength(before);
    shows(1, 2);
    view.nextMachine();
    shows(2, 2);
    view.nextMachine();
    expect(FakeWorker.last.sent.slice(before)).toStrictEqual([
      { type: 'focus', machine: 2 },
      { type: 'focus', machine: 1 },
    ]);
  });

  it('goes the other way round too', () => {
    shows(1, 3);
    view.nextMachine(-1);
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'focus', machine: 3 });
    shows(3, 3);
    view.nextMachine(-1);
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'focus', machine: 2 });
  });

  it('gets the commands while it shows; the speed is of the whole room', () => {
    shows(2, 2);
    powerButton();
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'powerButton', machine: 2 });
    setSpeed(4);
    expect(FakeWorker.last.sent.at(-1)).toStrictEqual({ type: 'setSpeed', speed: 4 });
  });

  it('keeps the machine that a message names itself', () => {
    shows(2, 2);
    expect(view.forView({ type: 'powerButton', machine: 1 }).machine).toBe(1);
  });

  it('lets go of the picked part when another machine shows', () => {
    shows(1, 2);
    selected.value = 'cpu0';
    shows(1, 2);
    expect(selected.value).toBe('cpu0');
    shows(2, 2);
    expect(selected.value).toBeNull();
  });

  it('is the first PC again in the next game', () => {
    shows(2, 2);
    startSim(null);
    expect(view.machinesView.value).toStrictEqual(view.NO_MACHINES);
  });
});
