// The desk chair in 3D: a modern task chair at real sizes (seat 490 mm up, back to about 1.05 m), pulled out from the desk and turned away from it,
// as left after use. A five-star base on twin-wheel castors, a gas lift, a fabric seat, an upholstered back on a moulded yoke, two armrests.
// Built in its own frame (millimetres, y up from the floor, the sitter facing -z), then set on the floor and turned. Pure scenery: nothing
// answers a click; the room merges its still parts by material (`mergeStatic`).
import { Group } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { backPad } from './chairback';
import { MM, bar, can, slab } from './chairkit';
import type * as kitTypes from './chairkit';
import { seatPad } from './chairseat';
import { yoke } from './chairyoke';
import { floorShadow } from './furniture/shapes';
import { FLOOR_Y } from './roomplan';

type Frame = kitTypes.Frame;

/** The base: a hub, five legs falling to the castors, each castor two wheels on a swivel. */
function castorBase(c: Group, { black, steel }: Frame): void {
  c.add(can([0, 95, 0], [42, 70], { m: black, sides: SEG.disc }));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3,
      ca = Math.cos(a),
      sa = Math.sin(a),
      tip = 315;
    c.add(
      bar(
        [
          [ca * 30, 125, sa * 30],
          [ca * tip, 88, sa * tip],
        ],
        19,
        { m: black, sides: SEG.cord },
      ),
    );
    c.add(can([ca * tip, 62, sa * tip], [12, 30], { m: steel, sides: SEG.smallDisc }));
    const wheel = new Group();
    for (const s of [-1, 1]) {
      wheel.add(can([s * 12, 26, -14], [26, 18], { m: black, axis: 'x', sides: SEG.roundCap }));
    }
    wheel.add(slab([0, 46, -10], [34, 26, 44], { m: black, radius: 6 }));
    wheel.position.set(ca * tip * MM, 0, sa * tip * MM);
    wheel.rotation.y = a * 1.7 + 0.4;
    c.add(wheel);
  }
}

/** The gas lift: a black sleeve, the chrome piston, the tilt box under the seat. */
function gasLift(c: Group, { black, steel }: Frame): void {
  c.add(
    can([0, 130, 0], [30, 160], { m: black, sides: SEG.disc }),
    can([0, 285, 0], [21, 125], { m: steel, sides: SEG.disc }),
  );
  c.add(slab([0, 425, 10], [230, 45, 260], { m: black, radius: 10 }));
  // (the height lever out from under the seat's west side)
  c.add(
    bar(
      [
        [-60, 420, -100],
        [-245, 405, -140],
      ],
      7,
      { m: steel, sides: SEG.frameBar },
    ),
  );
}

/** The seat: a moulded shell, the upholstered pad on it (`chairseat.ts`). */
function seat(c: Group, { black }: Frame): void {
  // (the shell stays inside the pad's rounded outline: a square plate's corners showed under it)
  c.add(slab([0, 457, 0], [410, 24, 390], { m: black, radius: 11 }));
  const pad = seatPad();
  pad.position.z = -5 * MM;
  c.add(pad);
}

/** The back: the upholstered cushion (`chairback.ts`) and the yoke that carries it from the tilt box (`chairyoke.ts`). */
function backRest(c: Group, frame: Frame): void {
  c.add(backPad(), ...yoke(frame));
}

/** The armrests: a post up from under each side of the seat, a soft pad on it. */
function armrests(c: Group, { black }: Frame): void {
  for (const s of [-1, 1]) {
    c.add(
      bar(
        [
          [s * 120, 440, 40],
          [s * 262, 440, 40],
        ],
        14,
        { m: black, sides: SEG.frameBar },
      ),
      bar(
        [
          [s * 262, 440, 40],
          [s * 268, 650, 20],
        ],
        18,
        { m: black },
      ),
    );
    c.add(slab([s * 268, 662, 0], [72, 28, 250], { m: black, radius: 12 }));
  }
}

/** The chair, its seat's middle over the floor point (x, z) in room units, turned `turn` radians from square to the desk. */
export function deskChair([x, z]: readonly [x: number, z: number], turn: number): Group {
  const root = new Group(),
    c = new Group();
  const frame: Frame = {
    black: mat(0x1d_1e_22, { roughness: 0.45 }),
    steel: mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.28 }),
  };
  castorBase(c, frame);
  gasLift(c, frame);
  seat(c, frame);
  backRest(c, frame);
  armrests(c, frame);

  c.rotation.y = turn;
  c.position.set(x, -FLOOR_Y, z);
  root.add(c, floorShadow([x, z], [760 * MM, 760 * MM], { k: 0.7 }));
  return root;
}
