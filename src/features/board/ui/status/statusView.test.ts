import { signal } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { serverSight } from '@/app/interaction';
import { machinesView } from '@/app/machinesView';
import { statusOverlay } from '@/app/statusOverlay';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { gameMenuOpen } from '@/core/ui/state';
import { badgesShow, keysShow, rackInView, rackMarks, statusView } from './statusView';

const step = vi.hoisted(() => ({
  now: null as { value: string | null } | null,
  rack: null as { value: 'here' | 'away' | null } | null,
  others: null as { value: boolean } | null,
}));
vi.mock(import('../viewStepNow'), () => {
  const viewStep = signal<'room' | 'case' | 'board' | 'chip' | null>('room'),
    rackStep = signal<'here' | 'away' | null>(null),
    othersInSight = signal(false);
  step.now = viewStep;
  step.rack = rackStep;
  step.others = othersInSight;
  return { viewStep, rackStep, othersInSight };
});
const seeOthers = (yes: boolean): void => {
  if (step.others) {
    step.others.value = yes;
  }
};
const atRack = (to: 'here' | 'away' | null): void => {
  if (step.rack) {
    step.rack.value = to;
  }
};
const goTo = (to: string | null): void => {
  if (step.now) {
    step.now.value = to;
  }
};
/** The marks on the parts, and those of the servers that are not in view. */
const marks = (): boolean[] => [badgesShow.value, rackMarks.value];

describe('when the Status overlay shows', () => {
  afterEach(() => {
    goTo('room');
    atRack(null);
    serverSight.value = null;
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

  it('shows with the PC in focus out of sight while other PCs are in the picture, but not at a rack or close to a board', () => {
    seeOthers(true);
    goTo(null);
    expect(statusView.value).toBe('room');
    atRack('here');
    expect(statusView.value).toBeNull();
    atRack(null);
    goTo('board');
    expect(statusView.value).toBeNull();
    seeOthers(false);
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

  it('marks the parts of a server at its rack, and the other servers from the room to its front and rear', () => {
    expect(marks()).toStrictEqual([false, true]);
    goTo(null);
    expect(marks()).toStrictEqual([false, false]);
    atRack('here');
    expect(marks()).toStrictEqual([true, true]);
    const seen = (['front', 'rear', 'open', 'cpu', 'cards'] as const).map((sight) => {
      serverSight.value = sight;
      return marks();
    });
    expect(seen).toStrictEqual([
      [true, true],
      [true, true],
      [true, false],
      [true, false],
      [true, false],
    ]);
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

describe('the Status overlay with a server in view', () => {
  const { value: none } = machinesView;
  afterEach(() => {
    machinesView.value = none;
    atRack('away');
    goTo('room');
  });

  it('stands at its rack, and in the near view there', () => {
    const server = machineAccount({ id: 2, kind: 'server', rack: { id: 'half', unit: 1 } });
    machinesView.value = { ...none, inView: 2, machines: [machineAccount(), server] };
    expect([rackInView.value, statusView.value]).toStrictEqual(['rack.half', 'room']);
    goTo(null);
    atRack('here');
    expect(statusView.value).toBe('case');
  });

  it('hides at a rack while a PC is in view', () => {
    machinesView.value = { ...none, inView: 1, machines: [machineAccount()] };
    goTo(null);
    atRack('here');
    expect([rackInView.value, statusView.value]).toStrictEqual([null, null]);
  });
});
