// The chips' views planned from a snapshot (`chipplan3d.ts`): a first plan sets every view; after that, only the views whose parts changed.
import { describe, expect, it, vi } from 'vitest';
import { builtinTheme } from '@/core/render/theme';
import { dev, snap } from '@/core/ui/testdata';
import { planViews } from './chipplan3d';
import type * as planTypes from './chipplan3d';

type To = planTypes.PlanTo;

const cpu = dev({ id: 'dev1', spec: 'cpu0', kind: 'cpu', slot: 'cpu0' }),
  gpu = dev({ id: 'dev2', spec: 'gpu1', kind: 'gpu', slot: 'pcie0' });

/** The views as a plan sets them, and the sources of the parts to point at. */
const views = () => ({
  theme: builtinTheme(),
  src: { cpuSpec: null, routerGeo: null, cards: new Map(), tpms: new Map(), helpers: new Map(), nics: new Map() },
  die: { setPlan: vi.fn<To['die']['setPlan']>(), clear: vi.fn<To['die']['clear']>() },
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
    expect(to.die.setPlan).toHaveBeenCalledOnce();
    expect(to.die.clear).not.toHaveBeenCalled();
    expect(to.gpu.setScene).toHaveBeenCalledOnce();
    expect(to.gpu.setScene.mock.calls[0]?.[1]).toHaveLength(1);
    expect(to.npu.setScene).toHaveBeenCalledOnce();
    expect(to.tpm.setScene).toHaveBeenCalledOnce();
    expect(to.nic.setScene).toHaveBeenCalledOnce();
    expect(src.cpuSpec?.id).toBe('cpu0');
    expect([...src.cards.keys()]).toStrictEqual(['pcie0']);
  });

  it('sets no view again when the parts are the ones it was planned from', () => {
    const to = views(),
      s = snap({ devices: [cpu, gpu] });
    const was = planViews(s, {}, to);
    expect(planViews(s, was, to)).toStrictEqual(was);
    expect(to.die.setPlan).toHaveBeenCalledOnce();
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
    expect(to.die.setPlan).toHaveBeenCalledOnce();
    expect(to.nic.setScene).toHaveBeenCalledOnce();
    planViews(snap({ devices: [gpu] }), now, to);
    expect(to.die.clear).toHaveBeenCalledOnce();
    expect(to.gpu.setScene).toHaveBeenCalledTimes(2);
    expect(src.cpuSpec).toBeNull();
    // (no snapshot: every view that held parts is emptied)
    planViews(null, now, to);
    expect(to.gpu.setScene).toHaveBeenCalledTimes(3);
    expect(src.cards.size).toBe(0);
  });
});
