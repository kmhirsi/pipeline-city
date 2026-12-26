import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { statusOverlay } from '@/app/statusOverlay';
import { gameMenuOpen } from '@/core/ui/state';
import { badgesShow, keysShow, statusView } from './statusView';

const step = vi.hoisted(() => ({ now: null as { value: string | null } | null }));
vi.mock(import('../viewStepNow'), () => {
  const viewStep = signal<'room' | 'case' | 'board' | 'chip' | null>('room');
  step.now = viewStep;
  return { viewStep };
});
const goTo = (to: string | null): void => {
  if (step.now) {
    step.now.value = to;
  }
};

describe('when the Status overlay shows', () => {
  afterEach(() => {
    goTo('room');
    statusOverlay.value = true;
    gameMenuOpen.value = false;
    for (const lens of [powerLens, airflowLens, networkLens, performanceLens]) {
      lens.value = false;
    }
  });

  it('shows in the room and the case view only', () => {
    const seen = ['room', 'case', 'board', 'chip', null].map((to) => {
      goTo(to);
      return statusView.value;
    });
    expect(seen).toStrictEqual(['room', 'case', null, null, null]);
  });

  it('marks the parts closer than the room, and goes with the switch and under another overlay', () => {
    const seen = ['room', 'case', 'board', 'chip', null].map((to) => {
      goTo(to);
      return badgesShow.value;
    });
    expect(seen).toStrictEqual([false, true, true, true, false]);
    goTo('case');
    powerLens.value = true;
    expect(badgesShow.value).toBe(false);
    powerLens.value = false;
    statusOverlay.value = false;
    expect(badgesShow.value).toBe(false);
  });

  it.each([
    ['Power', powerLens],
    ['Airflow', airflowLens],
    ['Network', networkLens],
    ['the menu', gameMenuOpen],
  ])('hides under %s and comes back after it', (_, on) => {
    on.value = true;
    expect(statusView.value).toBeNull();
    expect(statusOverlay.value).toBe(true);
    on.value = false;
    expect(statusView.value).toBe('room');
  });

  it('hides when the switch is off', () => {
    statusOverlay.value = false;
    expect(statusView.value).toBeNull();
  });

  it('comes with the Performance overlay in the room, and without the keys', () => {
    statusOverlay.value = false;
    performanceLens.value = true;
    expect([statusView.value, keysShow()]).toStrictEqual(['room', false]);
    goTo('case');
    expect(statusView.value).toBeNull();
  });
});
