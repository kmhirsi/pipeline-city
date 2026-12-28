// The focus goes from one PC to the other: which machine is live, whose layout it is, what the still one keeps, and the pair of lights.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { machinesView, NO_MACHINES } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { must } from '@/core/render/must';
import { LAYOUT_CASE, LAYOUT_TIER, setLayoutTier } from '../../layout/layout';
import { lampStep } from './pclamps';
import { glowStep } from './stillglow';
import { atDesk, spotOf } from './pcs';
import { twoPcs } from './pcs.testkit';
import { followFocus } from './pcswap';

/** The page shows PC `id`. */
const view = (id: number): void => {
  machinesView.value = { inView: id, machines: [] };
};
const tiers = (): number[] => [LAYOUT_TIER, LAYOUT_CASE];

beforeEach(() => {
  setLayoutTier(2, 2);
});
afterEach(() => {
  setLayoutTier(0, 0);
  snapshot.value = null;
  machinesView.value = NO_MACHINES;
});

describe('a change of focus', () => {
  it('changes nothing while the same PC is in view', () => {
    const { c, one, s } = twoPcs();
    snapshot.value = s;
    expect(followFocus(c)).toBe(true);
    expect([c.held.machine, c.held.focus, c.held.fresh]).toStrictEqual([one, 1, false]);
  });

  it('makes the other machine the live one, at its place and its layout, and builds nothing', () => {
    const { c, two, s2, dies } = twoPcs();
    snapshot.value = s2;
    view(2);
    expect(followFocus(c)).toBe(true);
    expect([c.held.machine, c.held.focus, c.held.fresh, c.held.snap]).toStrictEqual([two, 2, true, s2]);
    expect(c.live.chips).toBe(dies.two);
    expect(tiers()).toStrictEqual([1, 1]);
    expect(spotOf(c.held).x).toBeLessThan(-30_000);
  });

  it('leaves the last machine as its last snapshot has it: shut, its dies at rest', () => {
    const { c, one, s, s2, dies, calls } = twoPcs();
    snapshot.value = s2;
    view(2);
    followFocus(c);
    expect(c.held.others).toHaveLength(1);
    expect(c.held.others[0]).toMatchObject({ id: 1, s, chips: dies.one });
    expect(c.held.others[0]?.m).toBe(one);
    expect(one.quiet).toBe(true);
    expect(calls.one.closeDoor).toHaveBeenCalledOnce();
    expect(dies.one.rest).toHaveBeenCalledOnce();
  });

  it('gives the focus back with every machine kept', () => {
    const { c, one, two, s, s2, calls } = twoPcs();
    snapshot.value = s2;
    view(2);
    followFocus(c);
    snapshot.value = s;
    view(1);
    followFocus(c);
    expect([c.held.machine, c.held.others[0]?.m]).toStrictEqual([one, two]);
    expect(tiers()).toStrictEqual([2, 2]);
    expect(calls.one.dispose).not.toHaveBeenCalled();
    expect(calls.two.dispose).not.toHaveBeenCalled();
  });

  it('puts the desk’s PC in the title’s room once the game is over', () => {
    const { c, one, s2 } = twoPcs();
    snapshot.value = s2;
    view(2);
    followFocus(c);
    snapshot.value = null;
    machinesView.value = NO_MACHINES;
    expect(followFocus(c)).toBe(true);
    expect([c.held.machine, c.held.focus, c.held.snap]).toStrictEqual([one, 1, null]);
  });
});

describe('the pair of lights', () => {
  it('goes out in the last PC, then comes up in the one in focus: never two pairs', () => {
    const { c, one, two, s2 } = twoPcs();
    snapshot.value = s2;
    view(2);
    followFocus(c);
    lampStep(c.held, 0.1);
    expect(one.lampGain).toBeCloseTo(0.6);
    expect([one.rgb.parent, two.rgb.parent]).toStrictEqual([one.root, null]);
    lampStep(c.held, 1);
    lampStep(c.held, 0.1);
    expect([one.rgb.parent, two.rgb.parent, two.lampGain]).toStrictEqual([null, two.root, 0]);
    lampStep(c.held, 1);
    expect(two.lampGain).toBe(1);
  });
});

describe('the glow of the PC without the lights', () => {
  it('hangs in that PC only, and goes down and comes up with the pair', () => {
    const { c, one, two, s2 } = twoPcs();
    c.held.lamps = one;
    glowStep(c.held);
    const glow = must(c.held.glows[0], 'a sheet');
    const still = glow.material.opacity;
    expect([glow.parent, still > 0]).toStrictEqual([two.root, true]);
    snapshot.value = s2;
    view(2);
    followFocus(c);
    lampStep(c.held, 0.1);
    glowStep(c.held);
    expect(glow.parent).toBe(two.root);
    expect(glow.material.opacity).toBeLessThan(still);
    lampStep(c.held, 1);
    lampStep(c.held, 0.1);
    lampStep(c.held, 1);
    glowStep(c.held);
    expect([glow.parent, glow.material.opacity]).toStrictEqual([one.root, still]);
  });
});

describe('the desk’s layout', () => {
  it('is read with the other PC in focus, whose layout stands again after', () => {
    const { c, s2 } = twoPcs();
    snapshot.value = s2;
    view(2);
    followFocus(c);
    expect(atDesk(c.held, tiers)).toStrictEqual([2, 2]);
    expect(tiers()).toStrictEqual([1, 1]);
  });
});
