// The motions of the case, what is fixed to it, the board and the monitor (buildmotion.ts).
import { fanMotion, hold, k } from './keys';
import type { Motion } from './types';

type V3 = readonly [number, number, number];

/** How far a part that lands on a steel wall gives. */
const ON_STEEL = 6;

/** A part that hangs under the top panel or stands behind the front one: `off` the panel, along it to the glass a little, then away. */
const offPanel = (
  off: V3,
  sec: readonly [number, number, number, number],
  words: readonly [string, string][],
): Motion => {
  const at = (z: number): V3 => [off[0], off[1], z],
    say = (i: number): [string, string] => words[i] ?? ['', ''];
  return {
    dip: ON_STEEL,
    keys: [hold(sec[0], ...say(0)), k(at(0), sec[1], say(1)), k(at(700), sec[2], say(1)), k(at(4200), sec[3], say(2))],
  };
};

/** Down off the top panel, and back off the front one. */
const UNDER_TOP: V3 = [0, -220, 0],
  OFF_FRONT: V3 = [-220, 0, 0];

const radiator = (off: V3): Motion =>
  offPanel(
    off,
    [0.2, 0.35, 0.3, 0.65],
    [
      ['Undo the radiator screws', 'Tighten the radiator screws'],
      ['Pull the radiator off the fan mount', 'Press the radiator onto the fan mount'],
      ['Lift the radiator away', 'Bring the radiator over the mount'],
    ],
  );

// the radiator with the fans on it: the screws come out through the case panel, and the whole assembly leaves together
const assembly = (off: V3): Motion =>
  offPanel(
    off,
    [0.25, 0.35, 0.35, 0.75],
    [
      ['Undo the screws through the panel', 'Tighten the screws through the panel'],
      ['Pull the radiator and its fans off the panel', 'Press the radiator and its fans onto the panel'],
      ['Carry the radiator away with its fans', 'Bring the radiator and its fans over the mount'],
    ],
  );

/** A heat sink's fan: out of an open end of its housing, `x` along the rails, then straight up. */
const sinkFan = (x: number): Motion => ({
  dip: ON_STEEL,
  keys: [
    hold(0.1, 'Undo the four fan screws', 'Tighten the four fan screws'),
    k([x, 0, 0], 0.4, ['Slide the fan out of its housing', 'Slide the fan into its housing']),
    k([x, 0, 3000], 0.45, ['Lift the fan away', 'Bring the fan over its housing']),
  ],
});

export const SHELL_PART_MOTIONS: Record<string, Motion> = {
  // the shroud's cover comes off first: the supply slides off the rear wall (its rear leaves the wall's opening, it has the room: `basement3d.ts`), then comes out through the shroud's open side
  shroud: {
    dip: ON_STEEL,
    keys: [
      hold(0.3, 'Undo the two cover thumbscrews', 'Tighten the two cover thumbscrews'),
      k([0, 0, 2600], 0.6, ['Take the shroud cover off', 'Put the shroud cover on']),
    ],
  },
  psu: {
    dip: ON_STEEL,
    keys: [
      hold(0.3, 'Undo the four rear screws', 'Tighten the four rear screws'),
      k([240, 0, 0], 0.45, ['Slide the supply off the rear wall', 'Slide the supply back against the rear wall']),
      k([240, 0, 4200], 0.85, ['Lift the supply out of the shroud', 'Bring the supply into the shroud']),
    ],
  },
  // a fan comes off its own wall first (the top fan down, the front and rear fans inward), then out through the open side
  fan: fanMotion([0, 0, 420]),
  // a heat sink's fan sits in a housing under a cover with a round opening: it cannot rise through the cover, it slides out of the housing's open west end (the fan square is 920, the housing 980)
  'fan-sink': sinkFan(-1150),
  // (the memory sink's housing is open at both ends, and the VRM sink stands at its west one: its fan goes east)
  'fan-sink-east': sinkFan(1020),
  // (under a tower's fans: up the case past them before it lifts)
  'fan-sink-under': {
    dip: ON_STEEL,
    keys: [
      hold(0.1, 'Undo the four fan screws', 'Tighten the four fan screws'),
      k([-1150, 0, 0], 0.35, ['Slide the fan out of its housing', 'Slide the fan into its housing']),
      k([-1150, 630, 55], 0.25, ['Slide the fan past the cooler', 'Slide the fan past the cooler']),
      k([-1150, 630, 3000], 0.45, ['Lift the fan away', 'Bring the fan past the cooler']),
    ],
  },
  'fan-front': fanMotion([-160, 0, 0]),
  'fan-top': fanMotion([0, -160, 0]),
  'fan-rear': fanMotion([0, 0, 120]),
  // a fan on a radiator's mount is sandwiched between the case panel and the radiator (the screws go through the panel, the fan and into the radiator): it slides out along the
  // radiator, never down into it
  'fan-rad': {
    dip: ON_STEEL,
    keys: [
      hold(0.2, 'Undo the fan screws', 'Tighten the fan screws'),
      k([0, 0, 3400], 0.7, ['Slide the fan out along the radiator', 'Slide the fan in along the radiator']),
    ],
  },
  radiator: radiator(UNDER_TOP),
  'radiator-front': radiator(OFF_FRONT),
  assembly: assembly(UNDER_TOP),
  'assembly-front': assembly(OFF_FRONT),
  display: {
    dip: ON_STEEL,
    keys: [
      hold(0.18, 'Switch the monitor off', 'Switch the monitor on'),
      k([0, 600, 0], 0.29, ['Lift the monitor off the desk', 'Set the monitor on the desk']),
      k([0, 600, 3400], 0.53, ['Carry the monitor away', 'Bring the monitor over the desk']),
    ],
  },
  // (the board stands on its studs: it lifts just off them, slides its ports out of the rear opening, and only then comes away)
  board: {
    dip: ON_STEEL,
    keys: [
      hold(0.36, 'Undo the board screws', 'Tighten the board screws'),
      k([0, 0, 90], 0.24, ['Lift the board off its standoffs', 'Lower the board onto its standoffs']),
      k([260, 0, 90], 0.3, ['Slide the ports out of the rear opening', 'Slide the ports into the rear opening']),
      k([260, 0, 4200], 0.6, ['Take the board away', 'Bring the board over the tray']),
    ],
  },
  case: {
    dip: 0,
    keys: [
      k([0, 0, 0], 0.4, ['Set the case aside', 'Set the case down']),
      k([0, 0, 5200], 1.1, ['Take the case away', 'Bring the case over the desk']),
    ],
  },
};
