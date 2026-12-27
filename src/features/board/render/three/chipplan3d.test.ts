// The chips' views planned from a snapshot (`chipplan3d.ts`): a first plan sets every view; after that, only the views whose parts changed.
import { describe, expect, it, vi } from 'vitest';
import { builtinTheme } from '@/core/render/theme';
import { dev, snap } from '@/core/ui/testdata';
import { planViews } from './chipplan3d';
import type * as planTypes from './chipplan3d';

type To = planTypes.PlanTo;

const cpu = dev({ id: 'dev1', spec: 'cpu0', kind: 'cpu', slot: 'cpu0' }),
  gpu = dev({ id: 'dev2', spec: 'gpu1', kind: 'gpu', slot: 'pcie0' });

/** A server's processor in a socket. */
const at = (slot: string, more: Partial<typeof cpu> = {}) =>
  dev({ id: slot, spec: 'cpus1', kind: 'cpu', slot, ...more });

/** The die view of a socket. */
const aDie = () => ({
  socket: 0,
  setPlan: vi.fn<To['dies'][number]['setPlan']>(),
  clear: vi.fn<To['dies'][number]['clear']>(),
});

/** The views as a plan sets them, and the sources of the parts to point at. */
const views = () => ({
  theme: builtinTheme(),
  src: { cpus: new Map(), routerGeo: null, cards: new Map(), tpms: new Map(), helpers: new Map(), nics: new Map() },
  dies: [aDie(), aDie()] as const,
  gpu: { setScene: vi.fn<To['gpu']['setScene']>() },
  npu: { setScene: vi.fn<To['npu']['setScene']>() },
  tpm: { setScene: vi.fn<To['tpm']['setScene']>() },
  helper: { setScene: vi.fn<To['helper']['setScene']>() },
  nic: { setScene: vi.fn<To['nic']['setScene']>() },
});

describe('the plan of the chip views', () => {
  it('sets every view the first time, and fills the sources of the parts to point at', () => {
    const to = views();
    const src: To['src'] = to.src;
    planViews(snap({ devices: [cpu, gpu] }), {}, to);
    expect(to.dies[0].setPlan).toHaveBeenCalledOnce();
    expect(to.dies[0].clear).not.toHaveBeenCalled();
    expect(to.gpu.setScene).toHaveBeenCalledOnce();
    expect(to.gpu.setScene.mock.calls[0]?.[1]).toHaveLength(1);
    expect(to.npu.setScene).toHaveBeenCalledOnce();
    expect(to.tpm.setScene).toHaveBeenCalledOnce();
    expect(to.nic.setScene).toHaveBeenCalledOnce();
    expect(src.cpus.get(0)?.id).toBe('cpu0');
    expect([...src.cards.keys()]).toStrictEqual(['pcie0']);
  });

  it('sets no view again when the parts are the ones it was planned from', () => {
    const to = views(),
      s = snap({ devices: [cpu, gpu] });
    const was = planViews(s, {}, to);
    expect(planViews(s, was, to)).toStrictEqual(was);
    expect(to.dies[0].setPlan).toHaveBeenCalledOnce();
    expect(to.gpu.setScene).toHaveBeenCalledOnce();
    expect(to.npu.setScene).toHaveBeenCalledOnce();
    expect(to.tpm.setScene).toHaveBeenCalledOnce();
    expect(to.nic.setScene).toHaveBeenCalledOnce();
  });

  it('sets only the views whose parts changed: a card that came, a processor that went', () => {
    const to = views();
    const src: To['src'] = to.src;
    const was = planViews(snap({ devices: [cpu] }), {}, to);
    const now = planViews(snap({ devices: [cpu, gpu] }), was, to);
    expect(to.gpu.setScene).toHaveBeenCalledTimes(2);
    expect(to.dies[0].setPlan).toHaveBeenCalledOnce();
    expect(to.nic.setScene).toHaveBeenCalledOnce();
    planViews(snap({ devices: [gpu] }), now, to);
    expect(to.dies[0].clear).toHaveBeenCalledOnce();
    expect(to.gpu.setScene).toHaveBeenCalledTimes(2);
    expect(src.cpus.size).toBe(0);
    // (no snapshot: every view that held parts is emptied)
    planViews(null, now, to);
    expect(to.gpu.setScene).toHaveBeenCalledTimes(3);
    expect(src.cards.size).toBe(0);
  });

  it('gives each processor of a server its own die, by its socket', () => {
    const to = views();
    const src: To['src'] = to.src;
    const was = planViews(snap({ devices: [at('socket-s1'), at('socket-s0')] }), {}, to);
    expect(to.dies.map((d) => d.setPlan.mock.calls.length)).toStrictEqual([1, 1]);
    expect(to.dies.map((d) => d.socket)).toStrictEqual([0, 1]);
    // (the first one burns out: the second is the machine's first now, and still in its own socket)
    const now = planViews(snap({ devices: [at('socket-s0', { burnt: true }), at('socket-s1')] }), was, to);
    expect(to.dies[0].clear).toHaveBeenCalledOnce();
    expect(to.dies[1].socket).toBe(0);
    expect([...src.cpus.keys()]).toStrictEqual([1]);
    // (another model in the second socket stays off)
    planViews(snap({ devices: [at('socket-s0'), at('socket-s1', { spec: 'cpus2' })] }), now, to);
    expect([...src.cpus].map(([k, c]) => `${k} ${c.id}`)).toStrictEqual(['0 cpus1']);
    expect(to.dies[1].clear).toHaveBeenCalledOnce();
  });
});
