// The client keys' forms and sizes (docs: room.md "The client keys"), 23 units a mm. A key's own frame: x along it, its connector to the east with
// the tip at `TIP`, y toward the north of its label, z up out of the label's face, 0 in the middle of its thickness. Every form has its connector
// in the same place, so every form goes into the port alike. Pure data.

/** Layout units a millimetre. */
export const MM = 23;

/** The connector: where it leaves the body and where it ends (12 mm on), half its width (12 mm) and half its height (4.5 mm). */
export const FACE = 204,
  TIP = FACE + 12 * MM,
  PLUG = { y: 6 * MM, z: 2.25 * MM };
/** The furthest a key's back end may be: the letter that brings it is 1400 high, and the monitor's cable hangs behind the port. */
export const TAIL_MIN = -892;

/** The forms a workshop gets from its clients: `vault`, with its keypad and ring light, holds the Secure jobs only. */
export const FORMS = ['slim', 'swivel', 'slider', 'rubber', 'wood', 'vault'] as const;
export type Form = (typeof FORMS)[number];

/** A box of a key's shape, for how it rests on what lies under it: its span along the key and across it, half its thickness (`down`: under the middle). */
export interface Solid {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  down?: number;
}

/** The sticker's place on a key: its middle, its width (its height is `STICKER` of that), its height over the middle, its turn. */
interface StickerAt {
  x: number;
  y: number;
  z: number;
  w: number;
  turn: number;
}

/** Where a key's light is, and how big: a round window, or the ring round the vault's button. */
interface LampAt {
  x: number;
  y: number;
  z: number;
  r: number;
  ring: boolean;
}

export interface FormSpec {
  /** The body, less its connector: the box that stands for it, and what else sticks out. */
  body: Solid;
  extra: readonly Solid[];
  sticker: StickerAt;
  lamp: LampAt;
  /** Half the width of the circuit board inside, and its west end. */
  board: { y: number; x0: number };
}

/** The sticker's height for its width (22 x 12 mm). */
export const STICKER = 240 / 440;
/** How far the swivel key's cover is swung open (rad), its hinge, its reach from there, half its width, its sheet's faces. */
export const COVER = { turn: (172 * Math.PI) / 180, x: -213, reach: 655, y: 172, z0: 84, z1: 97 } as const;

const across = (y: number, x0: number, z: number): Solid => ({ x0, x1: FACE, y0: -y, y1: y, z });
/** The connector as a box. */
export const PLUG_SOLID: Solid = { x0: FACE, x1: TIP, y0: -PLUG.y, y1: PLUG.y, z: PLUG.z };

export const SPECS: Record<Form, FormSpec> = {
  // a bar of satin aluminium, 34 x 12.7 x 5.4 mm, its end cap anodised
  slim: {
    body: across(146, -590, 62),
    extra: [],
    sticker: { x: -148, y: 0, z: 62, w: 420, turn: 0 },
    lamp: { x: 138, y: 0, z: 62, r: 11, ring: false },
    board: { y: 118, x0: -420 },
  },
  // a plastic body that a folded steel cover turns round on its rivet
  swivel: {
    body: across(190, -403, 80),
    extra: [{ x0: -892, x1: -38, y0: -172, y1: 250, z: 101 }],
    sticker: { x: -560, y: 48, z: 97, w: 400, turn: COVER.turn - Math.PI },
    lamp: { x: 120, y: 0, z: 80, r: 13, ring: false },
    board: { y: 140, x0: -330 },
  },
  // a black shell with a slot on its shoulder: the thumb slides the connector out
  slider: {
    body: across(200, -650, 85),
    extra: [{ x0: -150, x1: 20, y0: 98, y1: 172, z: 108, down: 85 }],
    sticker: { x: -260, y: -42, z: 85, w: 460, turn: 0 },
    lamp: { x: 120, y: -42, z: 85, r: 12, ring: false },
    board: { y: 150, x0: -540 },
  },
  // a short silicone key, moulded in one with its loop
  rubber: {
    body: across(205, -520, 96),
    extra: [{ x0: -760, x1: -520, y0: -130, y1: 130, z: 60 }],
    sticker: { x: -190, y: 0, z: 97, w: 430, turn: 0 },
    lamp: { x: 112, y: 0, z: 96, r: 13, ring: false },
    board: { y: 140, x0: -400 },
  },
  // oiled walnut with a steel mouth, a brass eyelet and a loop of cord
  wood: {
    body: across(192, -600, 92),
    // (its cord, over the wood and behind it)
    extra: [
      { x0: -610, x1: -508, y0: -40, y1: 40, z: 115 },
      { x0: -742, x1: -600, y0: -60, y1: 60, z: 88 },
    ],
    sticker: { x: -170, y: 0, z: 92, w: 420, turn: 0 },
    lamp: { x: 118, y: 0, z: 92, r: 11, ring: false },
    board: { y: 130, x0: -400 },
  },
  // die-cast, with a keypad and a ring light round its seal
  vault: {
    body: across(216, -830, 104),
    extra: [],
    sticker: { x: -205, y: 0, z: 104, w: 400, turn: 0 },
    lamp: { x: 100, y: 0, z: 106, r: 66, ring: true },
    board: { y: 160, x0: -700 },
  },
};

/** The boxes a key of this form rests on. */
const SOLIDS = new Map(FORMS.map((f): [Form, readonly Solid[]] => [f, [SPECS[f].body, PLUG_SOLID, ...SPECS[f].extra]]));
export const solidsOf = (form: Form): readonly Solid[] => SOLIDS.get(form) ?? [];

/** The five forms a key of any other kind may have. */
const COMMON = FORMS.filter((f) => f !== 'vault');

/**
 * The form of key `id`: the vault for a Secure job, else one by the key's number, so it is the same for as long as the key exists. Five keys in a row have
 * the five forms, in an order that changes.
 */
export const formOf = (id: number, kind: string): Form =>
  kind === 'secure' ? 'vault' : (COMMON[(id * 2 + Math.floor(id / COMMON.length) * 3) % COMMON.length] ?? 'slim');
