// The copper of a small board whose nets the game does not know (an M.2 stick, the router's board, the window behind a die): buses between the parts that face
// each other, short runs that leave a part and dive at a via, a ground pour over the rest and the vias that stitch it. Pure geometry from the parts' own places, so a run always
// joins two parts, and no run touches another. The same input gives the same copper.
import type { RectLike } from '@/core/render/three/geometry';
import type { MaskCopper } from './pcbcopper3d';
import { elbows, PITCH, turn, turnPt, UNDER } from './pcbelbow3d';
import type * as elbowTypes from './pcbelbow3d';

type Pt = elbowTypes.Pt;
interface Run {
  pts: readonly Pt[];
  w: number;
}

/** A signal's width and the clearance between nets (units, 23 a mm). */
const SIG = 3.6,
  CLEAR = 4.5;
/** The most lines of one bus, and the longest gap a bus crosses. */
const MAX_LINES = 18,
  MAX_GAP = 900;
/** A via's ring and drill; the pitch of the stitching vias over the pour and along the board's edge. */
const VIA = 5,
  DRILL = 2.3,
  STITCH = 92,
  RIM = 58;

const right = (r: RectLike): number => r.x + r.w,
  bottom = (r: RectLike): number => r.y + r.h;
/** The distance from a point to a rectangle (0 inside). */
const offRect = ([x, y]: Pt, r: RectLike): number =>
  Math.hypot(Math.max(r.x - x, 0, x - right(r)), Math.max(r.y - y, 0, y - bottom(r)));

/** The distance from a point to a stretch. */
function offLine([x, y]: Pt, [a, b]: readonly [Pt, Pt]): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

const stretches = (pts: readonly Pt[]): [Pt, Pt][] => pts.slice(1).map((b, i): [Pt, Pt] => [pts[i] ?? b, b]);

/** Points along a run, `step` apart at most. */
const along = (pts: readonly Pt[], step: number): Pt[] =>
  stretches(pts).flatMap(([a, b]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    return Array.from({ length: n + 1 }, (_, k): Pt => [
      a[0] + ((b[0] - a[0]) * k) / n,
      a[1] + ((b[1] - a[1]) * k) / n,
    ]);
  });

/** The box round a run's points. */
function boxOf(pts: readonly Pt[]): RectLike {
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The sheet so far: what a new run must keep off. */
class Sheet {
  readonly runs: Run[] = [];
  readonly vias: Pt[] = [];
  /** The runs again, ready to measure: most are far from a point, which their box tells at once. */
  private readonly laid: { half: number; box: RectLike; lines: [Pt, Pt][] }[] = [];

  put(...runs: readonly Run[]): void {
    this.runs.push(...runs);
    this.laid.push(...runs.map(({ pts, w }) => ({ half: w / 2, box: boxOf(pts), lines: stretches(pts) })));
  }

  constructor(
    readonly board: RectLike,
    readonly parts: readonly RectLike[],
    readonly keep: readonly RectLike[],
  ) {}

  /** Whether copper `half` wide at `p` clears every run and via, and the board's edge. */
  clear(p: Pt, half: number): boolean {
    const { board: b } = this,
      need = half + CLEAR,
      inside = p[0] > b.x + 14 && p[0] < right(b) - 14 && p[1] > b.y + 14 && p[1] < bottom(b) - 14;
    return (
      inside &&
      this.keep.every((r) => offRect(p, r) > half + 2) &&
      this.vias.every((v) => Math.hypot(v[0] - p[0], v[1] - p[1]) >= need + VIA) &&
      this.laid.every((r) => offRect(p, r.box) >= need + r.half || r.lines.every((s) => offLine(p, s) >= need + r.half))
    );
  }

  /** Whether a run fits: it clears the copper, and meets no part but the ones it joins (`own`). */
  fits(pts: readonly Pt[], w: number, own: readonly RectLike[]): boolean {
    const others = this.parts.filter((r) => !own.includes(r));
    return along(pts, 6).every((p) => this.clear(p, w / 2) && others.every((r) => offRect(p, r) > w / 2 + 6));
  }
}

/** The lines of a bus from `a` east to `b` (`a` is west of it): straight where the parts face each other, else over by one 45-degree jog, the lines a pitch apart on it too. */
function busLines(a: RectLike, b: RectLike): Run[] {
  const x0 = right(a) - UNDER,
    x1 = b.x + UNDER,
    lo = Math.max(a.y, b.y) + 14,
    hi = Math.min(bottom(a), bottom(b)) - 14,
    faced = Math.floor((hi - lo) / PITCH) + 1;
  if (faced >= 3) {
    const n = Math.min(MAX_LINES, faced),
      y0 = (lo + hi) / 2 - ((n - 1) / 2) * PITCH;
    return Array.from({ length: n }, (_, k): Run => {
      const y = y0 + k * PITCH;
      return {
        pts: [
          [x0, y],
          [x1, y],
        ],
        w: SIG,
      };
    });
  }
  const room = Math.floor((Math.min(a.h, b.h) - 28) / PITCH) + 1,
    n = Math.min(8, room),
    from = a.y + a.h / 2,
    over = b.y + b.h / 2 - from,
    lean = PITCH * Math.tan(Math.PI / 8) * Math.sign(over),
    mid = (right(a) + b.x) / 2 - Math.abs(over) / 2;
  if (n < 2 || Math.abs(over) + n * PITCH > b.x - right(a) - 12) {
    return [];
  }
  return Array.from({ length: n }, (_, k): Run => {
    const o = k - (n - 1) / 2,
      y = from + o * PITCH,
      x = mid - o * lean;
    return {
      pts: [
        [x0, y],
        [x, y],
        [x + Math.abs(over), y + over],
        [x1, y + over],
      ],
      w: SIG,
    };
  });
}

/** One bus on the sheet: the lines that fit, when most of them do. Returns whether it is laid. */
function lay(s: Sheet, lines: readonly Run[], own: readonly RectLike[]): boolean {
  const good = lines.filter((l) => s.fits(l.pts, l.w, own)),
    laid = good.length >= 2 && good.length * 2 >= lines.length;
  if (laid) {
    s.put(...good);
  }
  return laid;
}

/** The bus between two linked parts: the first way that fits. */
function link(s: Sheet, [a, b]: readonly [RectLike, RectLike]): void {
  elbows(a, b).some((lines) =>
    lay(
      s,
      lines.map((pts) => ({ pts, w: SIG })),
      [a, b],
    ),
  );
}

/** The buses: each part to the ones east and south of it, the nearest first (two edges have none between them: one end is one of `parts`). */
function buses(s: Sheet, parts: readonly RectLike[]): void {
  // (a part has no gap to itself: the filter leaves it out)
  const pairs = s.parts.flatMap((a) =>
    s.parts.flatMap((b) => [
      { a, b, gap: b.x - right(a), down: false },
      { a, b, gap: b.y - bottom(a), down: true },
    ]),
  );
  const near = pairs.filter((p) => p.gap > 16 && p.gap < MAX_GAP && (parts.includes(p.a) || parts.includes(p.b)));
  for (const { a, b, down } of near.toSorted((p, q) => p.gap - q.gap)) {
    const lines = down
      ? busLines(turn(a), turn(b)).map(({ pts, w }) => ({ pts: pts.map((p) => turnPt(p)), w }))
      : busLines(a, b);
    lay(s, lines, [a, b]);
  }
}

/** The runs that leave one side of a part, straight out, and dive at a via: every other line goes on to a second row of vias. */
function escapes(s: Sheet, r: RectLike): void {
  const step = PITCH * 1.7;
  const leave = (at: (t: number, out: number) => Pt, len: number): void => {
    const n = Math.min(26, Math.floor((len - 20) / step) + 1);
    for (let k = 0; k < n; k++) {
      const t = (k - (n - 1) / 2) * step,
        end = at(t, k % 2 ? 40 : 24),
        pts = [at(t, -UNDER), end];
      if (s.fits(pts, SIG, [r]) && s.clear(end, VIA)) {
        s.put({ pts, w: SIG });
        s.vias.push(end);
      }
    }
  };
  const cx = r.x + r.w / 2,
    cy = r.y + r.h / 2;
  leave((t, o) => [cx + t, r.y - o], r.w);
  leave((t, o) => [cx + t, bottom(r) + o], r.w);
  leave((t, o) => [r.x - o, cy + t], r.h);
  leave((t, o) => [right(r) + o, cy + t], r.h);
}

/** The vias that tie the pour to the ground plane: a row along the board's edge, and a loose grid (`seed` shifts each) where nothing else is. */
function stitches(s: Sheet, seed: number): Pt[] {
  const { board: b, parts } = s,
    out: Pt[] = [];
  let n = seed + 1;
  const rnd = (): number => {
    n = (n * 16_807) % 2_147_483_647;
    return n / 2_147_483_647 - 0.5;
  };
  const add = (p: Pt): void => {
    const free = s.clear(p, VIA) && parts.every((r) => offRect(p, r) > VIA + 8);
    if (free && out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 24)) {
      out.push(p);
    }
  };
  for (let x = b.x + 26; x < right(b) - 20; x += RIM) {
    add([x, b.y + 20]);
    add([x, bottom(b) - 20]);
  }
  for (let y = b.y + 26; y < bottom(b) - 20; y += RIM) {
    add([b.x + 20, y]);
    add([right(b) - 20, y]);
  }
  for (let y = b.y + STITCH / 2; y < bottom(b); y += STITCH) {
    for (let x = b.x + STITCH / 2; x < right(b); x += STITCH) {
      add([x + rnd() * 40, y + rnd() * 40]);
    }
  }
  return out;
}

/** What a board without a netlist is routed from: its face, its parts, the lands and bare strips its copper keeps off, a seed. */
export interface PartsIn {
  board: RectLike;
  parts: readonly RectLike[];
  keep?: readonly RectLike[];
  /** Edge fingers: their buses start here (a rect like a part's). */
  edge?: readonly RectLike[];
  /** The runs of a board that has its own: only the short runs to the vias and the stitching are added. */
  runs?: readonly Run[];
  /** Parts that talk but do not face each other (two of `parts` or `edge`): their bus goes round a corner, before the others are laid. */
  links?: readonly (readonly [RectLike, RectLike])[];
  seed: number;
}

/** The copper between the parts of a board (see the header). */
export function partsCopper({ board, parts, keep = [], edge = [], runs, links = [], seed }: PartsIn): MaskCopper {
  const s = new Sheet(board, [...parts, ...edge], keep);
  for (const pair of links) {
    link(s, pair);
  }
  if (runs) {
    s.put(...runs);
  } else {
    buses(s, parts);
  }
  for (const r of parts) {
    escapes(s, r);
  }
  const ground = stitches(s, seed);
  return {
    traces: s.runs,
    vias: [...s.vias.map(([x, y]) => ({ x, y })), ...ground.map(([x, y]) => ({ x, y, gnd: true }))],
    keep,
    via: VIA,
    drill: DRILL,
    ring: VIA,
    hole: DRILL,
    pour: { clear: CLEAR, edge: 8, round: 6 },
  };
}
