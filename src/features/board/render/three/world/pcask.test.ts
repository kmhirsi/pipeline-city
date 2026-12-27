// The PC beside the one in focus: which one stands, what the page asks the sim for, and when the machine goes.
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import { machinesView, NO_MACHINES } from '@/app/machinesView';
import * as simLink from '@/app/simLink';
import { snap } from '@/core/ui/testdata';
import type { MachineSummary } from '@/worker/protocol';
import { LAYOUT_TIER, setLayoutTier } from '../../layout/layout';
import { quietCanvas } from '../testutil';
import { followBeside } from './pcask';
import { startPc } from './pcbuild';
import { emptyRoom, twoPcs } from './pcs.testkit';

quietCanvas();

vi.mock<Record<string, unknown>>(import('./pcbuild'), async (real) => ({
  ...(await real()),
  startPc: vi.fn<() => void>(),
}));

const isSummary = (x: unknown): x is MachineSummary => typeof x === 'object' && x !== null && 'id' in x;

/** The game has the PCs `ids`, the first of them in view. */
function game(...ids: number[]): void {
  const machines = ids.map((id): unknown => ({ id, kind: 'pc' })).filter((m) => isSummary(m));
  machinesView.value = { inView: ids[0] ?? 1, machines };
}

/** A worker that keeps what it is sent, and can answer. */
function worker() {
  const sent: unknown[] = [],
    heard: ((e: { data: unknown }) => void)[] = [],
    w: unknown = {
      postMessage: (m: unknown) => sent.push(m),
      addEventListener: (_: string, f: (e: { data: unknown }) => void) => heard.push(f),
    };
  const isWorker = (x: unknown): x is Worker => x === w;
  assert(isWorker(w));
  simLink.link.worker = w;
  const answer = (data: unknown): void => {
    for (const f of heard) {
      f({ data });
    }
  };
  return { sent, answer };
}

/** The world with PC 1 alone. */
function alone() {
  const { c } = twoPcs();
  c.held.other = null;
  return c;
}

beforeEach(() => {
  setLayoutTier(2, 2);
  vi.mocked(startPc).mockClear();
});
afterEach(() => {
  setLayoutTier(0, 0);
  machinesView.value = NO_MACHINES;
  simLink.link.worker = null;
});

describe('the PC beside', () => {
  it('is asked for once when the game has it and it does not stand yet, and built from the answer', () => {
    const c = alone(),
      { sent, answer } = worker(),
      s = snap({ boardTier: 1 });
    game(1, 2);
    followBeside(c);
    followBeside(c);
    expect(sent).toStrictEqual([{ type: 'readMachine', machine: 2 }]);
    answer({ type: 'machine', machine: 2, snapshot: s });
    expect(startPc).toHaveBeenCalledWith(c, 2, s);
  });

  it('is not asked for in a game with one PC, or before the first picture has its programs', () => {
    const c = alone(),
      { sent } = worker();
    game(1);
    followBeside(c);
    game(1, 2);
    c.held.warmed = false;
    followBeside(c);
    expect([sent, c.held.coming]).toStrictEqual([[], null]);
  });

  it('is asked for again when it did something, and follows the answer where it stands', () => {
    const { c, still, s2, calls } = twoPcs(),
      { sent, answer } = worker();
    c.held.room = emptyRoom();
    game(1, 2);
    still.stale = true;
    followBeside(c);
    followBeside(c);
    expect(sent).toStrictEqual([{ type: 'readMachine', machine: 2 }]);
    const now = { ...s2, powered: true };
    answer({ type: 'machine', machine: 2, snapshot: now });
    expect(calls.two.syncCables).toHaveBeenCalledWith(now, expect.anything());
    expect([c.held.other?.s, LAYOUT_TIER]).toStrictEqual([now, 2]);
  });

  it('is built again when the answer has other parts', () => {
    const { c, still } = twoPcs(),
      { answer } = worker(),
      s = snap({ boardTier: 3, caseTier: 3 });
    game(1, 2);
    still.stale = true;
    followBeside(c);
    answer({ type: 'machine', machine: 2, snapshot: s });
    expect(startPc).toHaveBeenCalledWith(c, 2, s);
  });

  it('stays while the game has it, and goes with it', () => {
    const { c, two, calls } = twoPcs();
    game(1, 2);
    followBeside(c);
    expect(c.held.other?.m).toBe(two);
    game(1);
    followBeside(c);
    expect([c.held.other, two.root.parent]).toStrictEqual([null, null]);
    expect(calls.two.dispose).toHaveBeenCalledOnce();
  });
});
