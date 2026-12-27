// What is in a key: a small board with a controller, one flash chip, a crystal, a few passives and the light, made of the PC parts' own pieces
// (`pcbkit3d.ts`, `pcbmask3d.ts`), and the way the data takes on it, from the flash through the controller to the connector.
import { Group } from 'three';
import { crystal, passiveRow, passives, pkg } from '@/features/board/render/three/pcbkit3d';
import { maskTop } from '@/features/board/render/three/pcbmask3d';
import { pcbSlab } from '@/features/board/render/three/pcbshape3d';
import { led } from '@/features/board/render/three/tpmboard3d';
import { FACE, MM, SPECS } from './dims';
import type { Form } from './types';

/** The board's faces, over the key's middle: it is 0.8 mm thick, and the parts stand on its upper face. */
const BOARD = { z0: -32, z1: -14 };
/** The heights that the data runs at: over the flash, over the controller, over the contacts. */
const HIGH = 14;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A box round its middle. */
const box = ([x, y]: readonly [number, number], w: number, h: number): Box => ({ x: x - w / 2, y: y - h / 2, w, h });

/** Where the parts stand on a form's board: the big ones along its middle, the clock and the light beside the controller. */
function planOf(form: Form): Record<'flash' | 'chip' | 'clock' | 'light', Box> {
  const { x0, y } = SPECS[form].board,
    { lamp } = SPECS[form],
    tall = 2 * y - 34,
    flash = Math.min(253, tall * 1.22),
    chip = Math.min(150, tall * 0.62),
    at = x0 + 24 + flash + 34 + chip / 2;
  return {
    flash: box([x0 + 24 + flash / 2, 0], flash, Math.min(207, tall)),
    chip: box([at, 0], chip, chip),
    clock: box([at + chip / 2 + 40, y - 40], 3.2 * MM * 0.7, 2.5 * MM * 0.7),
    light: box([lamp.ring ? lamp.x : Math.max(lamp.x, at + chip / 2 + 30), -lamp.y], 0.8 * MM, 1.6 * MM),
  };
}

/** The board's corners. */
function outlineOf(form: Form): [number, number][] {
  const { x0, y } = SPECS[form].board,
    x1 = FACE - 4;
  return [
    [x0, -y],
    [x1, -y],
    [x1, y],
    [x0, y],
  ];
}

/** The board of a form, in the key's own frame as it lies (3D: y up). */
export function insideOf(form: Form): Group {
  const { x0, y } = SPECS[form].board,
    g = new Group(),
    { flash, chip, clock, light } = planOf(form),
    r = { x: x0, y: -y, w: FACE - 4 - x0, h: 2 * y },
    { z1 } = BOARD;
  g.add(
    pcbSlab(outlineOf(form), BOARD, { mask: 0x1b_2c_4a }),
    maskTop(
      `usbkey:${form}`,
      { r, z: z1, px: 30 },
      {
        mask: '#1b2c4a',
        trace: '#33507e',
        parts: [
          { r: flash, ref: 'U2' },
          { r: chip, ref: 'U1' },
          { r: clock, ref: 'Y1' },
          { r: light, ref: 'D1' },
        ],
        pads: [-81, -27, 27, 81].map((at) => box([FACE - 34, at], 46, 26)),
        seed: 31,
      },
    ),
  );
  pkg(g, flash, { z: z1, h: 23, lines: ['KURA', 'KF64-B', '2631'] });
  pkg(g, chip, { z: z1, h: 19, lines: ['UC-210', '2628'] });
  crystal(g, clock, { z: z1, h: 16, value: '12.0' });
  passives(
    g,
    [
      ...passiveRow({ x: chip.x + 14, y: chip.y - 16, n: 4, step: chip.w / 4, pkg: '0402', turn: true }),
      ...passiveRow({ x: chip.x + chip.w + 22, y: -30, n: 3, step: 26, pkg: '0402', alongY: true }),
    ],
    z1,
  );
  led(g, { x: light.x + light.w / 2, y: light.y + light.h / 2 }, z1);
  g.rotation.x = -Math.PI / 2;
  g.name = 'key inside';
  return g;
}

/** The light on the board (3D, the key's frame): the window in the case stands over it. */
export function lightAt(form: Form): [number, number, number] {
  const { light } = planOf(form);
  return [light.x + light.w / 2, BOARD.z1 + 16, light.y + light.h / 2];
}

/** The lanes of the data: how far each runs beside the middle, on the flash and at the contacts. */
export const LANES = [-54, -18, 18, 54] as const;

/** Where a bit of data is at the share `s` (0 on the flash, 1 at the contacts' tips) of the lane `lane` (3D, the key's frame): it dips from chip to chip. */
export function wayAt(form: Form, lane: number, s: number): [number, number, number] {
  const { flash, chip } = planOf(form),
    from = flash.x + flash.w * 0.3,
    to = FACE + 200,
    x = from + (to - from) * s,
    over = (b: Box): number => Math.min(1, Math.max(0, Math.min(x - b.x, b.x + b.w - x) / 12)),
    lift = Math.max(over(flash), over(chip)),
    // (into the controller the lanes close up, and out of it to the contacts they open again)
    mid = chip.x + chip.w / 2,
    near = Math.min(1, Math.abs(x - mid) / (chip.w * 0.9)),
    on = x > FACE - 20 ? 8 : BOARD.z1 + 6 + (HIGH - BOARD.z1 - 2) * lift;
  return [x, on, lane * (0.45 + 0.55 * near)];
}
