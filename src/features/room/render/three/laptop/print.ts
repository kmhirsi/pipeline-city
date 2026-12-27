// What is printed on the laptop (`laptop.ts`): the keys' legends and the holes of the two speakers beside them, on one sheet, so all of it is one
// draw. (Nothing is on the lid's back: the camera never sees it.)
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { paintLow } from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';
import { MM } from '../propUnits';
import { laptopKeys } from './keys';
import type * as keyTypes from './keys';
import { BODY, KEY_TOP, WELL } from './plan';

type P3 = readonly [number, number, number];

/** The sheet: the deck's part from `x0`, `z0` on (millimetres); pixels a millimetre. */
const SHEET = { x0: -152, z0: WELL.z - WELL.d / 2, w: 304, d: WELL.d },
  PX = 6;
/** A speaker's field of holes: its middle (x), its width, a hole's radius and the step between two. */
const SPEAKER = { x: 147.2, w: 7.2, r: 0.42, step: 1.8 } as const;

const INK = '#eceff4',
  FAINT = '#c3c9d2',
  HOLE = '#0a0b0d';

/** A legend's size (mm): a pair of signs, a word, a letter. */
const sizeOf = ({ label, over }: keyTypes.LaptopKey): number => {
  if (over !== '') {
    return 4;
  }
  return label.length > 1 ? 3.5 : 5.2;
};

function legend(c: CanvasRenderingContext2D, k: keyTypes.LaptopKey): void {
  const x = k.x - SHEET.x0,
    z = k.z - SHEET.z0 + 0.2;
  c.fillStyle = k.label.length > 1 && !k.accent ? FAINT : INK;
  c.font = `600 ${sizeOf(k)}px "Plex Cond", system-ui, sans-serif`;
  if (k.over === '') {
    c.fillText(k.label, x, z);
    return;
  }
  c.fillText(k.over, x, z - 2.9);
  c.fillText(k.label, x, z + 2.7);
}

function speaker(c: CanvasRenderingContext2D, side: number): void {
  c.fillStyle = HOLE;
  const { x, w, r, step } = SPEAKER;
  for (let z = 4; z < SHEET.d - 3; z += step) {
    for (let dx = -w / 2; dx <= w / 2 + 0.01; dx += step) {
      c.beginPath();
      c.arc(side * x - SHEET.x0 + dx, z, r, 0, 2 * Math.PI);
      c.fill();
    }
  }
}

function drawSheet(c: CanvasRenderingContext2D): void {
  c.scale(PX, PX);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const k of laptopKeys()) {
    legend(c, k);
  }
  speaker(c, -1);
  speaker(c, 1);
}

/** A quad of the sheet: its corners in the laptop's frame (mm; north west, north east, south east, south west as printed) and its part of the sheet (mm). */
interface Patch {
  at: readonly [P3, P3, P3, P3];
  from: readonly [x0: number, y0: number, x1: number, y1: number];
}

/** A part of the deck from `x0` to `x1`, `up` over the desk, with what the sheet has there. */
const deckPatch = (x0: number, x1: number, up: number): Patch => {
  const n = SHEET.z0,
    s = SHEET.z0 + SHEET.d;
  return {
    at: [
      [x0, up, n],
      [x1, up, n],
      [x1, up, s],
      [x0, up, s],
    ],
    from: [x0 - SHEET.x0, 0, x1 - SHEET.x0, SHEET.d],
  };
};

/** The patches as one geometry in room units. */
function patches(list: readonly Patch[]): threeTypes.BufferGeometry {
  const at: number[] = [],
    uv: number[] = [];
  for (const { at: corner, from } of list) {
    const [nw, ne, se, sw] = corner,
      [x0, y0, x1, y1] = from;
    for (const [p, u, v] of [
      [nw, x0, y0],
      [sw, x0, y1],
      [se, x1, y1],
      [nw, x0, y0],
      [se, x1, y1],
      [ne, x1, y0],
    ] as const) {
      at.push(p[0] * MM, p[1] * MM, p[2] * MM);
      uv.push(u / SHEET.w, 1 - v / SHEET.d);
    }
  }
  const g = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
    .setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}

/** The print over the keys' tops and the speakers. Null without a canvas. */
export function laptopPrint(): Mesh | null {
  const map = paintLow({ w: SHEET.w * PX, h: Math.round(SHEET.d * PX) }, drawSheet);
  if (!map) {
    return null;
  }
  const edge = WELL.w / 2,
    out = SPEAKER.x + SPEAKER.w / 2 + 1,
    deck = BODY.deck + 0.06;
  const g = patches([
    deckPatch(-edge, edge, BODY.deck + KEY_TOP + 0.1),
    deckPatch(-out, -edge, deck),
    deckPatch(edge, out, deck),
  ]);
  const m = new Mesh(
    g,
    new MeshStandardMaterial({
      map,
      // (the board's own light through the legends: they read in the shade and at night)
      emissive: 0xff_ff_ff,
      emissiveMap: map,
      emissiveIntensity: 0.3,
      transparent: true,
      depthWrite: false,
      roughness: 0.55,
    }),
  );
  m.receiveShadow = true;
  return seeThrough(m);
}
