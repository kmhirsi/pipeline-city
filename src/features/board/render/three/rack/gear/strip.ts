// The rack's power strips (docs/render/rack.md "The gear"): the upright one for a rear post of the full rack (A and B), and the 1 unit one for the half rack's
// rear. Both are the same aluminium box with C13 outlets (`mains.ts`), a breaker, an ampere display and a light for each outlet's phase.
import { Group } from 'three';
import { LAMP, Lamps } from './lamps';
import type * as lampsTypes from './lamps';
import { outlet } from './mains';
import { LitPanel, word } from './panel';
import { FONT, SEG, block, decal, decalMat, drum, face, mat, mm, screws, settled, tex } from './parts';
import type * as partsTypes from './parts';
import { FLAT, FLAT_CORD, FLAT_OUTLET_Y, UPRIGHT, outletsAcross, outletsUp } from './sizes';
import type { StripState } from './state';

export type StripName = 'a' | 'b';
/** The colour of a strip and of the plugs in it: blue is A, red is B. */
export const STRIP_TONE = { a: 0x2f_63_c8, b: 0xc2_3a_3a } as const;
const LIT = 1.4;

/** Its fixed words: its letter, the outlets' numbers. `u` turns a place along the strip into the print's. */
function numbers(g: Group, spots: readonly { x: number; y: number }[], key: string): void {
  const xs = spots.map((s) => s.x),
    ys = spots.map((s) => s.y),
    [x0, x1, y0, y1] = [Math.min(...xs) - 24, Math.max(...xs) + 24, Math.min(...ys) - 20, Math.max(...ys) + 20],
    px = 3,
    map = tex(`rack-strip-${key}`, (x1 - x0) * px, (y1 - y0) * px, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#d6d1c2';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `600 ${3.6 * px}px ${FONT}`;
      const tall = y1 - y0 > x1 - x0;
      for (const [k, { x, y }] of spots.entries()) {
        const [tx, ty] = tall ? [x - 19, y] : [x, y + 13.2];
        c.fillText(String(k + 1), (tx - x0) * px, h - (ty - y0) * px);
      }
    });
  g.add(decal(face([x0, x1], [y0, y1]), 2, decalMat(map, { cut: true, rough: 0.6 })));
}

/** An outlet's light (mm). */
const spot = (x: number, y: number): lampsTypes.LampSpot => ({ x, y, z: 0.2, w: 2.2, h: 2.2 });

interface StripShape {
  name: StripName;
  /** The box (mm): across, up. */
  w: number;
  h: number;
  outlets: readonly { x: number; y: number }[];
  /** The control end: the display's and the breaker's middles. */
  display: { x: number; y: number };
  breaker: { x: number; y: number };
  key: string;
}

/** A strip in its own frame: its face at z 0 looks along +z, its box behind it. */
export class PowerStrip {
  readonly root = new Group();
  readonly lamps: Lamps;
  readonly display: LitPanel;
  /** The breaker's rocker, which jumps out when it trips. */
  readonly rocker = new Group();

  constructor(
    L: partsTypes.Looks,
    readonly shape: StripShape,
  ) {
    const g = new Group(),
      { w, h, outlets, display, breaker, name, key } = shape,
      tone = mat(STRIP_TONE[name], { roughness: 0.5 }),
      { d } = UPRIGHT;
    this.root.name = `power strip ${name}`;
    g.add(block({ x: [-w / 2, w / 2], y: [0, h], z: [-d, 0] }, L.front, 2));
    for (const o of outlets) {
      outlet(g, o, L);
    }
    numbers(g, outlets, key);
    const bx = breaker;
    g.add(
      // (its colour: a band by the control end, the same as its plugs')
      block({ x: [bx.x - 15, bx.x + 15], y: [bx.y - 19, bx.y - 16.4], z: [0, 0.8] }, tone),
      block({ x: [bx.x - 12, bx.x + 12], y: [bx.y - 14, bx.y + 14], z: [0, 1.6] }, L.plastic, 1),
      block({ x: [display.x - 19, display.x + 19], y: [display.y - 10, display.y + 10], z: [0, 1] }, L.plastic, 0.8),
    );
    const tall = h > w,
      ends = tall ? [10, h - 10].map((y) => ({ x: 0, y: mm(y), z: 0 })) : [];
    g.add(screws(ends, 'z+', mm(3), L.bright));
    this.rocker.add(
      block({ x: [-7, 7], y: [-10, 10], z: [-1.6, 2.6] }, L.plastic, 1),
      block({ x: [-5, 5], y: [4, 6], z: [2.6, 2.8] }, tone),
    );
    this.rocker.position.set(mm(bx.x), mm(bx.y), mm(1.6));
    this.display = new LitPanel({ x: display.x, y: display.y, z: 1.1, w: 34, h: 16, px: 8 });
    this.lamps = new Lamps([
      ...outlets.map(({ x, y }) => (tall ? spot(x + 18, y) : spot(x + 11, y + 13.2))),
      { x: bx.x, y: bx.y + 17, z: 0.3, w: 8, h: 2 },
    ]);
    this.root.add(settled(g), settled(this.rocker), this.lamps.mesh, this.display.mesh);
    this.show({ amps: 0, tripped: false });
  }

  /** What it says: its amperes, a green light for each outlet that has power; tripped: all dead but the breaker's red light. */
  show({ amps, tripped }: StripState): void {
    const n = this.shape.outlets.length;
    for (let k = 0; k < n; k++) {
      this.lamps.set(k, LAMP.green, tripped ? 0 : LIT);
    }
    this.lamps.set(n, tripped ? LAMP.red : LAMP.green, LIT);
    this.rocker.rotation.x = tripped ? 0.32 : -0.2;
    const text = tripped ? 'TRIP' : `${amps.toFixed(1)} A`;
    this.display.say(text, (c) => {
      word(c, this.shape.name.toUpperCase(), {
        x: 2,
        y: 8,
        size: 8,
        color: this.shape.name === 'a' ? '#5b8cff' : '#ff6a6a',
      });
      word(c, text, { x: 32.5, y: 8, size: 9, color: tripped ? '#ff5a78' : '#58e08a', align: 'right' });
    });
  }
}

/** An upright strip `len` mm long, its control end on top, its foot at y 0. */
export function uprightStrip(name: StripName, len: number, L: partsTypes.Looks): PowerStrip {
  const outlets = outletsUp(len).map((y) => ({ x: 0, y }));
  return new PowerStrip(L, {
    name,
    w: UPRIGHT.w,
    h: len,
    outlets,
    display: { x: 0, y: len - 40 },
    breaker: { x: 0, y: len - 84 },
    key: `up-${outlets.length}`,
  });
}

/** The 1 unit strip on its two brackets, which bring it back from the rear posts: its plugs stay inside the rack's depth. */
export function flatStrip(L: partsTypes.Looks): PowerStrip {
  const outlets = outletsAcross().map((x) => ({ x, y: FLAT_OUTLET_Y })),
    y = FLAT.h / 2,
    s = new PowerStrip(L, {
      name: 'a',
      w: FLAT.w,
      h: FLAT.h,
      outlets,
      display: { x: -160, y },
      breaker: { x: -110, y },
      key: 'flat',
    }),
    g = new Group();
  for (const k of [-1, 1]) {
    const x = [k * 219 - 1, k * 219 + 1] as const,
      tab = k > 0 ? ([218, 241] as const) : ([-241, -218] as const);
    g.add(
      block({ x, y: [0, FLAT.h], z: [-20, FLAT.z - 0.4] }, L.front),
      block({ x: tab, y: [0, FLAT.h], z: [FLAT.z - 2, FLAT.z - 0.4] }, L.front),
    );
  }
  const spots = [-1, 1].map((k) => ({ x: mm(k * 232.5), y: mm(y), z: mm(FLAT.z - 0.4) }));
  // (the gland that its own lead leaves by)
  const gland = { x: mm(FLAT_CORD.x), y: -mm(FLAT_CORD.y), z0: 0, z1: mm(9), r: mm(7), sides: SEG.disc };
  g.add(screws(spots, 'z+', mm(4), L.bright), drum(gland, L.plastic));
  s.root.add(settled(g));
  return s;
}
