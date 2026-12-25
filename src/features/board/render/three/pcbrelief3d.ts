// How copper under a solder mask is painted on the small boards (pcbcopper3d.ts, rampaint3d.ts): the pour is a flat step over the laminate, a run a second step over it, each with
// a dark edge where the mask dips beside it and a lit one where it climbs. The light comes from the top left, as the packages' markings have it.

type XY = readonly (readonly [number, number])[];

/** The colours of one mask: the pour, a run on it, a run's lit edge, the dip beside copper. */
export interface Tones {
  pour: string;
  run: string;
  lit: string;
  dip: string;
}

/** The three channels of '#rrggbb'. */
const channels = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** `a` mixed `t` of the way to `b` (0 to 1). */
export function blend(a: string, b: string, t: number): string {
  const p = channels(a),
    q = channels(b);
  return `#${p
    .map((v, i) =>
      Math.round(v + ((q[i] ?? 0) - v) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** How bright a colour looks (0 to 255). */
const bright = (hex: string): number => {
  const [r, g, b] = channels(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** The least step in brightness from a mask to its copper: under a black mask the copper still shows. */
const STEP = 24;

/** The colours for a mask and its copper (`trace`: the copper's own shade under the mask, made lighter when it is too near the mask's). */
export function tonesOf(mask: string, trace: string): Tones {
  const at = bright(trace),
    copper = blend(trace, '#ffffff', Math.max(0, STEP - (at - bright(mask))) / (255 - at));
  return {
    pour: blend(mask, copper, 0.55),
    run: blend(copper, '#ffffff', 0.06),
    lit: blend(copper, '#ffffff', 0.24),
    dip: blend(mask, '#000000', 0.4),
  };
}

/** What strokes a polyline on the canvas: `w` wide and moved by `dx`, `dy`, all in the board's units. */
export type Strand = (pts: XY, w: number, move: { dx: number; dy: number; style: string }) => void;

/** Runs with their relief: every dip first, then the copper, then the lit edges, so the lines of a bus do not shade each other. */
export function reliefRuns(strand: Strand, runs: readonly { pts: XY; w: number }[], t: Tones): void {
  for (const r of runs) {
    strand(r.pts, r.w + 1.6, { dx: 0.5, dy: 0.8, style: t.dip });
  }
  for (const r of runs) {
    strand(r.pts, r.w, { dx: 0, dy: 0, style: t.run });
  }
  for (const r of runs) {
    const w = Math.min(1.4, r.w * 0.34),
      e = (r.w - w) * 0.35;
    strand(r.pts, w, { dx: -e, dy: -e, style: t.lit });
  }
}
