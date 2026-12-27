// Dev only: the movements and the states of the rack's gear, one by one (docs/render/rack.md "The gear in the dev views"). The preview plays them.
import type * as poseTypes from './gearpose';
import type * as overlayTypes from './overlays';
import type * as stateTypes from './state';
import { switchState } from './state';

export interface GearPlay {
  /** Seconds one way. */
  sec: number;
  pose?: (u: number) => poseTypes.GearPose;
  state?: (u: number) => Partial<stateTypes.GearState>;
  overlay?: overlayTypes.OverlayName;
}

/** The gear at work: two servers that talk, a cable to the home, the battery supply on the wall's power. */
export const AT_WORK: stateTypes.GearState = {
  switch: switchState({ 0: 0.3, 1: 0.8, 2: 0.1, 3: 0.5, 4: 0.9, 5: 0.1, 24: 0.6 }),
  battery: { mode: 'line', charge: 1, watts: 700, worn: false },
  strips: { a: { amps: 5.8, tripped: false }, b: { amps: 5.2, tripped: false } },
};
/** The gear with no power at all. */
const DEAD: stateTypes.GearState = {
  switch: { on: false, ports: [] },
  battery: { mode: 'off', charge: 0, watts: 0, worn: false },
  strips: { a: { amps: 0, tripped: false }, b: { amps: 0, tripped: false } },
};
const battery = (s: Partial<stateTypes.BatteryState>): Partial<stateTypes.GearState> => ({
  battery: { ...AT_WORK.battery, ...s },
});

export const PLAYS: Readonly<Record<string, GearPlay>> = {
  // the movements
  server: { sec: 2.4, pose: (u) => ({ servers: [0, u] }) },
  switch: { sec: 3, pose: (u) => ({ switch: { out: u } }) },
  lid: { sec: 1.6, pose: (u) => ({ switch: { out: 1, open: u }, battery: { out: 1, open: u } }) },
  battery: { sec: 3.4, pose: (u) => ({ battery: { out: u } }) },
  cover: { sec: 1.2, pose: (u) => ({ battery: { cover: u } }) },
  trays: { sec: 2.2, pose: (u) => ({ battery: { cover: 1, trays: [Math.min(1, u * 2), Math.max(0, u * 2 - 1)] } }) },
  blank: { sec: 1, pose: (u) => ({ blanks: { 3: u } }) },
  // the states
  off: { sec: 1, state: () => DEAD },
  outage: { sec: 14, state: (u) => battery({ mode: 'battery', charge: 1 - u }) },
  charging: { sec: 14, state: (u) => battery({ mode: 'charging', charge: u }) },
  worn: { sec: 1, state: () => battery({ worn: true }) },
  fan: { sec: 1, state: () => ({ switch: { ...AT_WORK.switch, fault: 'fan' } }) },
  tripped: { sec: 1, state: () => ({ strips: { ...AT_WORK.strips, a: { amps: 0, tripped: true } } }) },
  // the overlays
  frames: { sec: 1, pose: () => ({ switch: { out: 1, open: 1 } }), overlay: 'switch' },
  energy: { sec: 1, pose: () => ({ battery: { out: 1, open: 1 } }), overlay: 'battery' },
  outageenergy: {
    sec: 14,
    pose: () => ({ battery: { out: 1, open: 1 } }),
    state: (u) => battery({ mode: 'battery', charge: 1 - u }),
    overlay: 'battery',
  },
};
