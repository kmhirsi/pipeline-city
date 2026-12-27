// The motions of the side panel, the cables and the parts that come off the board (buildmotion.ts).
import { hold, k, lift, PUMP_TWIST } from './keys';
import type { Key, Motion } from './types';

const CABLE: Motion = {
  keys: [
    k([0, 0, 260], 0.39, ['Pull the plug out', 'Push the plug home']),
    k([0, 0, 2600], 0.61, ['Lift the cable clear', 'Lower the cable to its socket']),
  ],
};

/** How far a card and other heavy parts dip as they land. */
const HEAVY = 25;
/** How far a stick and the CPU give as their latches are worked. */
const PRESS = 4;
/** How far an M.2 stick springs up at its screw's end (rad), and how far it tips yet as it is carried away. */
const SPRUNG = -0.35,
  CARRIED = -0.2;

/** A key the part tips at. */
const tipped = (x: Key, tilt: number): Key => ({ ...x, tilt });

/** How long the four thumb nuts of a cooler take, each a moment after the last (s). */
const NUTS = 0.45;

const SINK_PINS = hold(0.1, 'Undo the push pins', 'Press the push pins in');

/** A small heat sink on the board: its push pins, then straight up (a radiator hangs right above it), `up` the case enough to pass what stands below it. */
const sinkMotion = (over: string, up: number): Motion => ({
  keys: [
    SINK_PINS,
    k([0, 0, 80], 0.2, ['Lift the heat sink off', 'Press the heat sink on']),
    k([0, up, 125], 0.15, ['Lift the heat sink off', 'Press the heat sink on']),
    k([0, up, 3400], 0.65, ['Take the heat sink away', `Bring the heat sink over the ${over}`]),
  ],
});

// (the way of a part that comes off the board ends up or down the case, not straight at the glass: seen from the front it goes away, it does not only fade)
export const BOARD_PART_MOTIONS: Record<string, Motion> = {
  side: { keys: [hold(0.1, 'Undo the side panel', 'Close the side panel')] },
  cable: CABLE,
  ram: {
    press: PRESS,
    keys: [
      hold(0.2, 'Press the two latches out', 'Click the two latches shut'),
      ...lift({
        rise: 260,
        away: [0, 700, 2400],
        sec: [0.28, 0.42],
        verbs: [
          'Lift the stick out of its socket',
          'Take the stick away',
          'Bring the stick over the socket',
          'Press the stick home',
        ],
      }),
    ],
  },
  cpu: {
    press: PRESS,
    keys: [
      hold(0.25, 'Lift the load lever', 'Lower the load lever and lock it'),
      ...lift({
        rise: 200,
        away: [0, 700, 2800],
        sec: [0.35, 0.5],
        verbs: [
          'Lift the CPU straight up',
          'Take the CPU away',
          'Bring the CPU over the socket',
          'Lower the CPU into the socket',
        ],
      }),
    ],
  },
  // (a tower does not twist: it is long, and a turn swings its ends into the rear fan and the RAM; it eases straight up off the paste)
  cooler: {
    dip: HEAVY,
    keys: [
      hold(NUTS, 'Undo the four mounting screws', 'Tighten the four mounting screws'),
      k([0, 0, 420], 0.45, ['Ease the cooler off the CPU', 'Press the cooler onto the CPU']),
      k([0, 500, 3600], 0.7, ['Lift the cooler away', 'Bring the cooler over the CPU']),
    ],
  },
  // the loop's pump head is round: it twists a little about its axis as it rises, to break it free of the paste (its hoses are off by then)
  pump: {
    keys: [
      hold(NUTS, 'Undo the four mounting screws', 'Tighten the four mounting screws'),
      {
        ...k([0, 0, 180], 0.4, ['Twist the pump head free of the paste', 'Press the pump head onto the CPU']),
        turn: PUMP_TWIST,
      },
      { ...k([0, 500, 3400], 0.65, ['Lift the pump away', 'Bring the pump over the CPU']), turn: PUMP_TWIST },
    ],
  },
  // the loop's hoses come off as one step before the pump or the radiator, and go on last (`sim/removal.ts` HOSES): the compression rings, then the ends slide
  // off their fittings (`slide`), then the pair is carried out on its own weight (`LoopHoses.pose`)
  hoses: {
    keys: [
      hold(0.23, 'Undo the compression rings', 'Tighten the compression rings'),
      { ...k([0, 0, 0], 0.3, ['Pull the hoses off the fittings', 'Push the hoses onto the fittings']), slide: 1 },
      { ...k([0, 0, 2800], 0.47, ['Lift the hoses out', 'Bring the hoses to the fittings']), slide: 1 },
    ],
  },
  // a card: its bracket's thumbscrew, its slot's latch, then the free end leads it out of the slot
  gpu: {
    tilt: -0.02,
    dip: HEAVY,
    keys: [
      hold(0.3, 'Undo the bracket screws', 'Tighten the bracket screws'),
      hold(0.12, 'Press the slot latch', 'The slot latch clicks'),
      k([0, 0, 520], 0.43, ['Pull the card out of the slot', 'Press the card into the slot']),
      k([0, -900, 4800], 0.65, ['Lift the card away', 'Bring the card over the slot']),
    ],
  },
  npu: {
    tilt: -0.025,
    dip: HEAVY,
    keys: [
      hold(0.25, 'Undo the bracket screw', 'Tighten the bracket screw'),
      hold(0.12, 'Press the slot latch', 'The slot latch clicks'),
      k([0, 0, 480], 0.4, ['Pull the card out of the slot', 'Press the card into the slot']),
      k([0, -900, 4400], 0.58, ['Lift the card away', 'Bring the card over the slot']),
    ],
  },
  nic: {
    tilt: -0.03,
    keys: [
      hold(0.2, 'Undo the bracket screw', 'Tighten the bracket screw'),
      hold(0.1, 'Press the slot latch', 'The slot latch clicks'),
      k([0, 0, 420], 0.3, ['Pull the card out of the slot', 'Press the card into the slot']),
      k([0, -700, 3400], 0.45, ['Lift the card away', 'Bring the card over the slot']),
    ],
  },
  // an M.2 stick: with its screw out its free end springs up, it slides out of the socket along its own tilt, then comes away
  storage: {
    keys: [
      hold(0.15, 'Undo the retaining screw', 'Tighten the retaining screw'),
      tipped(k([0, 0, 0], 0.2, ['Let the free end spring up', 'Press the free end down']), SPRUNG),
      tipped(k([260, 0, 90], 0.2, ['Slide the drive out of its socket', 'Slide the drive into its socket']), SPRUNG),
      tipped(k([260, -700, 2600], 0.35, ['Lift the drive away', 'Bring the drive to its socket']), CARRIED),
    ],
  },
  // a SATA drive on its tray (drivecage3d.ts): its plugs come out, the latch frees it, it slides its whole length out of the cage toward the glass, then comes away
  tray: {
    keys: [
      hold(0.12, 'Pull the two drive plugs out', 'Push the two drive plugs in'),
      hold(0.1, 'Press the tray latch', 'The tray latch clicks'),
      k([0, 0, 3650], 0.7, ['Slide the tray out of the cage', 'Slide the tray into the cage']),
      k([0, 600, 5200], 0.45, ['Take the drive away on its tray', 'Bring the tray to its bay']),
    ],
  },
  tpm: {
    keys: [
      k([0, 0, 220], 0.35, ['Pull the module off its header', 'Press the module onto its header']),
      k([0, -600, 2400], 0.55, ['Lift the module away', 'Bring the module over its header']),
    ],
  },
  // (the module's plug sits in a low connector, its holes over two posts: straight out of them, then away)
  helper: {
    keys: [
      k([0, 0, 200], 0.35, [
        'Pull the module off its connector and its two posts',
        'Press the module onto its connector and its two posts',
      ]),
      k([-300, -300, 2400], 0.55, ['Lift the module away', 'Bring the module over its connector']),
    ],
  },
  // (the pump's two fittings reach over its lower edge)
  'vrm-sink': sinkMotion('VRM', 75),
  // (a tower's fans stand over the sink's lower half, a millimetre above it: it comes out from under them first, clear of the CPU power plug)
  'vrm-sink-under': {
    keys: [
      SINK_PINS,
      k([20, 0, 26], 0.2, ['Lift the heat sink off', 'Press the heat sink on']),
      k([130, 660, 26], 0.4, ['Slide the heat sink out from under the cooler', 'Slide the heat sink under the cooler']),
      k([130, 660, 3400], 0.5, ['Take the heat sink away', 'Bring the heat sink to the VRM']),
    ],
  },
  'ram-sink': sinkMotion('memory', 0),
};
