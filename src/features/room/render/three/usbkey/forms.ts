// The bodies of the keys (`dims.ts` has their sizes): a bar of aluminium, one in a steel cover that swings, one that slides, one of silicone, one of
// walnut, and the die-cast vault for the Secure jobs. Each shows its job's kind twice: on its sticker, and in a part of its own in the kind's colour.
import { Color } from 'three';
import { CAPS, GRAIN, PATCHES, STICKER_PX, capPatch, cellOf, digitPatch, stickerPatch } from './cells';
import { COVER, SPECS, STICKER } from './dims';
import { KINDS } from './kinds';
import { hole, rounded, wall } from './pieces';
import type { Form, KeyLook, Kit, Look, Outline, Solid, Span } from './types';

const DARK: Look = { c: '#1b1c20', rough: 0.5, metal: 0.05, cell: GRAIN.worn },
  SATIN: Look = { c: '#9599a2', rough: 0.36, metal: 0.85, cell: GRAIN.brushed },
  STEEL: Look = { c: '#b9babf', rough: 0.28, metal: 0.92, cell: GRAIN.brushed },
  BRASS: Look = { c: '#d4af5f', rough: 0.3, metal: 1 },
  CAST: Look = { c: '#3a3d46', rough: 0.42, metal: 0.7, cell: GRAIN.worn },
  WALNUT: Look = { c: '#7a4a2e', rough: 0.55, metal: 0, cell: GRAIN.wood },
  GLASS: Look = { c: '#0b1416', rough: 0.15, metal: 0 },
  GAP: Look = { c: '#0b0c0e', rough: 0.9, metal: 0 };

/** The kind's colour as an anodised metal, a satin plastic or a soft silicone. */
const tinted = (kind: KeyLook['kind'], rough: number, metal: number): Look => ({
  c: KINDS[kind].tint,
  rough,
  metal,
  cell: metal > 0.3 ? GRAIN.brushed : GRAIN.worn,
});

/** The same colour on a whole body: a dark, dusty one, as a small thing may be bright and a large one not. */
const muted = (look: Look): Look => ({
  ...look,
  c: `#${new Color(look.c).lerp(new Color('#2a2d32'), 0.42).getHexString()}`,
});

const spanOf = ({ x0, x1, y0, y1 }: Solid): Span => ({ x0, x1, y0, y1 });

/** A form's builder: `k` collects its pieces, `kind` colours them. */
type Builder = (k: Kit, kind: KeyLook['kind']) => void;

const square = (x: number, y: number, r: number): Span => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });
/** A hole with a rounded metal eye in it. */
function eyelet(k: Kit, [x, y]: readonly [number, number], z: number): void {
  const n = k.n(5, 2);
  k.of(BRASS).cushion(
    [rounded(square(x, y, 46), [46, 46], n), hole(x, y, { r: 27, n })],
    wall([-z - 6, z + 6], [5, 1]),
  );
}

const slim: Builder = (k, kind) => {
  const { body } = SPECS.slim,
    n = k.n(4),
    cut = -470;
  k.of(SATIN).cushion([rounded({ ...spanOf(body), x0: cut }, [3, 16], n)], wall([-body.z, body.z], [9, k.n(3)]));
  k.of(GAP).box({ x0: cut - 5, x1: cut + 5, y0: 6 - body.y1, y1: body.y1 - 6 }, [6 - body.z, body.z - 6]);
  k.of(tinted(kind, 0.4, 0.6)).cushion(
    [rounded({ ...spanOf(body), x1: cut - 4 }, [44, 3], n), hole(-540, 0, { r: 22, long: 24, n: k.n(4, 2) })],
    wall([-body.z, body.z], [9, k.n(3)]),
  );
};

const swivel: Builder = (k, kind) => {
  const { body } = SPECS.swivel,
    { turn, x, reach, y, z0, z1 } = COVER,
    n = k.n(8, 3);
  k.of(muted(tinted(kind, 0.5, 0.05))).cushion(
    [rounded(spanOf(body), [190, 24], n)],
    wall([-body.z, body.z], [16, k.n(3)], 0),
  );
  k.frame(turn, x);
  const sheet: Outline = rounded({ x0: -y, x1: reach, y0: -y, y1: y }, [y, 8], n);
  for (const s of [
    [z0, z1],
    [-z1, -z0],
  ] as const) {
    k.of(STEEL).cushion([sheet], wall(s, [3, 1]));
  }
  // the fold at its end
  k.cushion(
    [rounded({ x0: reach - 13, x1: reach + 7, y0: -y, y1: y }, [2, 9], k.n(3))],
    wall([-z1 + 2, z1 - 2], [3, 1]),
  );
  if (k.fine) {
    k.of({ ...STEEL, cell: cellOf(PATCHES.maker, { x0: 440, x1: 620, y0: 26, y1: -26 }) });
  }
  // the rivet
  k.of(SATIN).cushion([rounded(square(0, 0, 38), [38, 38], k.n(5, 2))], wall([-z1 - 5, z1 + 5], [5, k.n(2)]));
  k.frame();
};

const slider: Builder = (k, kind) => {
  const { body } = SPECS.slider,
    [w, e] = [-560, 150],
    side = spanOf(body);
  // the shell, its tail in the kind's colour, and the steel lip that the connector slides out of
  k.of(DARK).cushion([rounded({ ...side, x0: w, x1: e }, [3, 3], 1)], wall([-body.z, body.z], [14, k.n(3)], 0));
  k.of(tinted(kind, 0.45, 0.05)).cushion(
    [rounded({ ...side, x1: w - 3 }, [60, 3], k.n(5)), hole(-606, 0, { r: 18, long: 0, n: k.n(4, 2) })],
    wall([-body.z, body.z], [14, k.n(3)], 0),
  );
  k.of(SATIN).cushion([rounded({ ...side, x0: e + 3 }, [3, 18], k.n(4))], wall([-body.z, body.z], [14, k.n(3)]));
  k.of(GAP).box({ x0: w - 6, x1: e + 6, y0: 12 - body.y1, y1: body.y1 - 12 }, [12 - body.z, body.z - 12]);
  // the slot and the thumb piece at its front end
  const track = { x0: -420, x1: 60, y0: 122, y1: 148 };
  k.face([rounded(track, [13, 13], k.n(4))], [0, body.z + 0.6], 1);
  const at = { x0: -150, x1: 20, y0: 98, y1: 172 };
  k.of(tinted(kind, 0.45, 0.05)).cushion([rounded(at, [14, 14], k.n(3))], wall([body.z, body.z + 14], [5, k.n(2)]));
  if (k.fine) {
    for (let x = -118; x <= -10; x += 27) {
      k.cushion(
        [rounded({ x0: x - 5, x1: x + 5, y0: 108, y1: 162 }, [4, 4], 2)],
        wall([body.z + 12, body.z + 22], [3, 1]),
      );
    }
  }
};

const rubber: Builder = (k, kind) => {
  const { body } = SPECS.rubber,
    look = muted(tinted(kind, 0.82, 0));
  k.of(look).cushion([rounded(spanOf(body), [90, 46], k.n(6, 2))], wall([-body.z, body.z], [38, k.n(5, 2)]));
  // the loop, moulded on
  const eye = hole(-640, 0, { r: 36, long: 46, n: k.n(7, 2) });
  k.cushion(
    [rounded({ x0: -760, x1: -470, y0: -130, y1: 130 }, [120, 10], k.n(8, 2)), eye],
    wall([-52, 52], [14, k.n(4)]),
  );
  if (k.fine) {
    for (const x of [-452, -424]) {
      k.cushion(
        [rounded({ x0: x - 6, x1: x + 6, y0: -100, y1: 100 }, [6, 6], 3)],
        wall([body.z - 6, body.z + 5], [4, 2]),
      );
    }
    // (the label sits in a shallow bed)
    k.of({ ...look, c: '#1d1e22' }).face(
      [rounded({ x0: -414, x1: 34, y0: -126, y1: 126 }, [20, 20], 4)],
      [0, body.z + 0.3],
      1,
    );
  }
};

const wood: Builder = (k, kind) => {
  const { body } = SPECS.wood,
    lip = 158,
    x = -522;
  k.of(WALNUT).cushion(
    [rounded({ ...spanOf(body), x1: lip }, [70, 3], k.n(6)), hole(x, 0, { r: 40, n: k.n(5, 2) })],
    wall([-body.z, body.z], [20, k.n(4)]),
  );
  k.of(STEEL).cushion(
    [rounded({ ...spanOf(body), x0: lip + 3 }, [3, 22], k.n(4))],
    wall([-body.z, body.z], [14, k.n(3)]),
  );
  eyelet(k, [x, 0], body.z);
  // a loop of cord through the eye
  const half = [
    [x, 0, 0],
    [x - 8, 6, 78],
    [x - 34, 16, 106],
    [x - 76, 28, 88],
    [x - 122, 44, 40],
    [x - 176, 40, 8],
  ] as const;
  const line = [
    ...half,
    [x - 206, 0, 0] as const,
    ...half
      .slice(1)
      .map(([a, b, c]) => [a, -b, -c] as const)
      .toReversed(),
  ];
  k.of(tinted(kind, 0.9, 0)).loop(k.fine ? round(line) : line, 11, k.n(7, 4));
};

type Point = readonly [number, number, number];
/** A closed line with each side cut at a quarter and three quarters. */
const eased = (line: readonly Point[]): Point[] =>
  line.flatMap((p, i): Point[] => {
    const q = line[(i + 1) % line.length] ?? p,
      at = (t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    return [at(0.25), at(0.75)];
  });
/** A closed line with its corners eased, twice over. */
function round(line: readonly Point[]): Point[] {
  return eased(eased(line));
}

const vault: Builder = (k, kind) => {
  const { body, lamp } = SPECS.vault;
  k.of(CAST).cushion(
    [rounded(spanOf(body), [46, 26], k.n(5)), hole(-792, 0, { r: 15, long: 0, n: k.n(4, 2) })],
    wall([-body.z, body.z], [13, k.n(3)], 0),
  );
  // the well of the keypad, a hair over the face, and its caps
  k.of({ ...GAP, rough: 0.6 }).face(
    [rounded({ x0: -758, x1: -428, y0: -166, y1: 166 }, [18, 18], k.n(4))],
    [0, body.z + 0.5],
    1,
  );
  for (const [i] of k.fine ? CAPS.entries() : []) {
    const at = square(-712 + (i % 3) * 119, 122 - Math.floor(i / 3) * 81, 33);
    keycap(k, { ...at, x0: at.x0 - 16, x1: at.x1 + 16 }, i);
  }
  // the seal: a button inside its ring of light, which the kind's colour rims
  const { x, y, r } = lamp;
  k.of(tinted(kind, 0.4, 0.6)).cushion(
    [rounded(square(x, y, r + 20), [r + 20, r + 20], k.n(8, 3)), hole(x, y, { r: r + 8, n: k.n(8, 3) })],
    wall([body.z - 2, body.z + 6], [3, 1]),
  );
  k.of({ ...SATIN, cell: cellOf(PATCHES.seal, square(x, y, r - 12)) }).cushion(
    [rounded(square(x, y, r - 10), [r - 10, r - 10], k.n(8, 3))],
    wall([body.z - 2, body.z + 5], [4, k.n(2)]),
  );
};

/** One cap of the keypad, its digit on it. */
function keycap(k: Kit, at: Span, i: number): void {
  k.of({
    c: '#c9cbd2',
    rough: 0.7,
    metal: 0,
    cell: cellOf(capPatch(i), { ...at, x0: at.x0 + 16, x1: at.x1 - 16 }),
  }).cushion([rounded(at, [12, 12], 2)], wall([SPECS.vault.body.z, SPECS.vault.body.z + 8], [4, 1]));
}

const BUILD: Record<Form, Builder> = { slim, swivel, slider, rubber, wood, vault };

/** The window over the light: a small dark lens (the vault's is a ring, dark too). */
function lens(k: Kit, form: Form): void {
  const { x, y, z, r, ring } = SPECS[form].lamp,
    n = k.n(5, 2);
  k.of(GLASS).face(
    ring
      ? [rounded(square(x, y, r + 8), [r + 8, r + 8], n + 3), hole(x, y, { r: r - 10, n: n + 3 })]
      : [rounded(square(x, y, r), [r, r], n)],
    [0, ring ? z : z + 0.7],
    1,
  );
}

/** The paper sticker on a key: its kind's print, and the job's number in digits of its own. */
function sticker(k: Kit, { form, kind, no }: KeyLook): void {
  const { x, y, z, w, turn } = SPECS[form].sticker,
    h = w * STICKER,
    at = { x0: -w / 2, x1: w / 2, y0: -h / 2, y1: h / 2 },
    px = w / STICKER_PX.w;
  k.frame(turn, x, y).of({ c: '#ffffff', rough: 0.85, metal: 0, cell: cellOf(stickerPatch(kind), at) });
  if (!k.fine) {
    k.face([rounded(at, [1, 1], 1)], [0, z + 1.5], 1).frame();
    return;
  }
  k.cushion([rounded(at, [9, 9], 3)], wall([z - 2, z + 1.5], [0.5, 1]));
  for (const [i, d] of String(no % 100_000)
    .split('')
    .entries()) {
    const [x0, y1] = [at.x0 + (206 + i * 31) * px, at.y1 - 134 * px],
      cell = { x0, x1: x0 + 31 * px, y0: y1 - 43 * px, y1 },
      printed = cellOf(digitPatch(Number(d)), cell);
    k.of({ c: '#ffffff', rough: 0.85, metal: 0, cell: printed });
    k.face([rounded(cell, [1, 1], 1)], [0, z + 2.5], 1);
  }
  k.frame();
}

/** The whole body of a key, less its connector. */
export function bodyOf(k: Kit, look: KeyLook): void {
  BUILD[look.form](k.frame(), look.kind);
  lens(k, look.form);
  sticker(k, look);
}
