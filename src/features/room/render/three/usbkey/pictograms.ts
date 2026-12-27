// The little pictures on the keys' stickers, one a kind, drawn round the origin in the ink that is set, `s` from the middle to an edge.
import type { KindId } from './types';

type Ctx = CanvasRenderingContext2D;
type Line = readonly (readonly [number, number])[];

/** Strokes in units of `s`. */
function strokes(c: Ctx, s: number, lines: readonly Line[]): void {
  c.lineWidth = s * 0.2;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (const l of lines) {
    for (const [i, [x, y]] of l.entries()) {
      if (i === 0) {
        c.moveTo(x * s, y * s);
      } else {
        c.lineTo(x * s, y * s);
      }
    }
  }
  c.stroke();
}
const ring = (c: Ctx, [x, y, r]: readonly [number, number, number]): void => {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.stroke();
};
const oval = (c: Ctx, [y, rx, ry]: readonly [number, number, number], a: readonly [number, number]): void => {
  c.beginPath();
  c.ellipse(0, y, rx, ry, 0, a[0], a[1]);
  c.stroke();
};

/** A chip: its body, its legs, and what is on it. */
function chip(c: Ctx, s: number, inside: () => void): void {
  const legs = [-0.4, 0, 0.4].flatMap((v): Line[] => [
    [
      [v, -0.95],
      [v, -0.68],
    ],
    [
      [v, 0.68],
      [v, 0.95],
    ],
    [
      [-0.95, v],
      [-0.68, v],
    ],
    [
      [0.68, v],
      [0.95, v],
    ],
  ]);
  strokes(c, s, [
    ...legs,
    [
      [-0.62, -0.62],
      [0.62, -0.62],
      [0.62, 0.62],
      [-0.62, 0.62],
      [-0.62, -0.62],
    ],
  ]);
  inside();
}

/** The strokes of the kinds that are strokes alone. */
const DRAWN: Partial<Record<KindId, readonly Line[]>> = {
  log: [
    [
      [-0.75, -0.6],
      [0.75, -0.6],
    ],
    [
      [-0.75, 0],
      [0.4, 0],
    ],
    [
      [-0.75, 0.6],
      [0.6, 0.6],
    ],
  ],
  calc: [
    [
      [-0.8, -0.4],
      [-0.1, -0.4],
    ],
    [
      [-0.45, -0.75],
      [-0.45, -0.05],
    ],
    [
      [0.2, 0.3],
      [0.8, 0.3],
    ],
    [
      [0.2, 0.65],
      [0.8, 0.65],
    ],
    [
      [0.55, -0.8],
      [-0.55, 0.8],
    ],
  ],
  checksum: [
    [
      [-0.75, 0.05],
      [-0.2, 0.6],
      [0.8, -0.6],
    ],
  ],
  maths: [
    [
      [0.65, -0.55],
      [0.65, -0.8],
      [-0.6, -0.8],
      [0.1, 0],
      [-0.6, 0.8],
      [0.65, 0.8],
      [0.65, 0.55],
    ],
  ],
  hpc: [-0.7, 0, 0.7].map((y) => [
    [-0.8, y],
    [-0.35, y],
    [0, y * 0.2],
    [0.8, y * 0.2],
  ]),
  other: [
    [
      [0, -0.8],
      [0.75, -0.4],
      [0.75, 0.45],
      [0, 0.85],
      [-0.75, 0.45],
      [-0.75, -0.4],
      [0, -0.8],
    ],
  ],
};

/** The kinds that need round lines. */
const ROUND: Partial<Record<KindId, (c: Ctx, s: number) => void>> = {
  scan: (c, s) => {
    strokes(c, s, [
      [
        [0.35, 0.35],
        [0.85, 0.85],
      ],
    ]);
    ring(c, [-0.18 * s, -0.18 * s, 0.6 * s]);
  },
  db: (c, s) => {
    strokes(c, s, [
      [
        [-0.7, -0.55],
        [-0.7, 0.55],
      ],
      [
        [0.7, -0.55],
        [0.7, 0.55],
      ],
    ]);
    oval(c, [-0.55 * s, 0.7 * s, 0.28 * s], [0, 2 * Math.PI]);
    oval(c, [0, 0.7 * s, 0.28 * s], [0, Math.PI]);
    oval(c, [0.55 * s, 0.7 * s, 0.28 * s], [0, Math.PI]);
  },
  web: (c, s) => {
    strokes(c, s, [
      [
        [-0.85, 0],
        [0.85, 0],
      ],
    ]);
    ring(c, [0, 0, 0.85 * s]);
    oval(c, [0, 0.38 * s, 0.85 * s], [0, 2 * Math.PI]);
  },
  secure: (c, s) => {
    c.fillRect(-0.7 * s, -0.15 * s, 1.4 * s, 1.05 * s);
    c.lineWidth = s * 0.22;
    c.beginPath();
    c.arc(0, -0.2 * s, 0.45 * s, Math.PI, 0);
    c.stroke();
  },
  gpu: (c, s) => {
    chip(c, s, () => {
      c.beginPath();
      c.moveTo(-0.22 * s, -0.32 * s);
      c.lineTo(0.38 * s, 0);
      c.lineTo(-0.22 * s, 0.32 * s);
      c.fill();
    });
  },
  npu: (c, s) => {
    chip(c, s, () => {
      ring(c, [0, 0, 0.2 * s]);
    });
  },
};

export function pictogram(c: Ctx, kind: KindId, s: number): void {
  const lines = DRAWN[kind];
  if (lines) {
    strokes(c, s, lines);
  }
  ROUND[kind]?.(c, s);
}
