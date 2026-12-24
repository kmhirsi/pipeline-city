// A tower's stepped tops (`crown.ts`): stages that shrink toward a finial, as a stone tower ends; and a notch, one part of the top carried
// higher than the rest, as a glass tower's is.
import { STYLES } from '../plan';
import { inset, Kind } from './basics';
import { floodlit, rod, stage, tipOf, toward } from './crowning';
import type { Crowning, Span, Tips } from './crowntypes';
import { midOf } from './roofing';
import type { Rect } from './types';

/** The stages' heights from the foot up, each one's share against the first's; and how far off (m) a far block at Low keeps two stages only. */
const SHARES = [1, 0.82, 0.68, 0.56, 0.46] as const,
  LOW_TWO = 1800;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The stages of a stepped top from the roof up: each set in by `step` from the one under it and lower than it, a whole number of storeys. */
function stagesOf(
  { b, top: { t, h } }: Crowning,
  { n, rise, step }: { n: number; rise: number; step: number },
): Span[] {
  const { storey } = STYLES[b.style],
    shares = SHARES.slice(0, n),
    out: Span[] = [];
  let total = 0,
    y = h;
  for (const s of shares) {
    total += s;
  }
  for (const [i, s] of shares.entries()) {
    const r = inset(t, step * (i + 1));
    if (Math.min(r.x1 - r.x0, r.z1 - r.z0) < 4.5) {
      break;
    }
    const y1 = y + Math.max(1, Math.round((rise * s) / total / storey)) * storey;
    out.push([r, y, y1]);
    y = y1;
  }
  return out;
}

/** A far block at Low keeps three stages at most (the first, the middle one and the last); past `LOW_TWO` metres, the first and the last. */
function fewer(stages: Span[], away: number): Span[] {
  const [first] = stages,
    mid = stages[Math.floor(stages.length / 2)],
    last = stages.at(-1);
  if (stages.length < 3 || !first || !mid || !last) {
    return stages;
  }
  return away < LOW_TWO ? [first, mid, last] : [first, last];
}

/**
 * A stepped top: two to four stages of the tower's own walls, each set in from the one under it and lower than it. On the last, nothing, a
 * rod on its plinth, or a low roof under a short rod. A lit one's stages are each lit from their foot.
 */
export function stepped(c: Crowning): Tips {
  const {
      m,
      b,
      top: { h, cx, cz },
      short,
      k,
      own,
      glow,
    } = c,
    // (a skyline tower has two or three tall setbacks: five short ones were a pyramid far off)
    n = h > 100 ? 2 + Math.floor(own() * 1.6) : 3 + Math.floor(own() * 1.6),
    rise = clamp(h * (0.09 + own() * 0.08), 9, 48),
    step = clamp(short * (0.065 + own() * 0.04), 1.2, 4.5),
    end = own(),
    fh = (4 + own() * 7) * k,
    all = stagesOf(c, { n, rise, step });
  let y = h,
    last: Rect = c.top.t;
  for (const [r, , y1] of c.low ? fewer(all, c.away) : all) {
    stage(c, r, [y, y1]);
    y = y1;
    last = r;
  }
  if (end < 0.35 || all.length === 0) {
    return tipOf(cx, y, cz);
  }
  // a last slim block under a rod, taller on some and in the floodlights: no hipped roof (the owner's skyline is a modern one)
  const up = end < 0.7 ? 1.6 : Math.min(last.x1 - last.x0, last.z1 - last.z0) * 0.5;
  if (glow === undefined) {
    // (the tower's own stone, or dark anodized metal)
    m.set(end < 0.7 ? b.frame : toward(b, 0x4b_50_56, 0.72), Kind.Plain);
  } else {
    floodlit(m, glow, [y, up * 1.3]);
  }
  m.box(inset(last, Math.min(last.x1 - last.x0, last.z1 - last.z0) * 0.3), [y, y + up], { top: true });
  rod(m, [cx, y + up, cz], [fh, 0.5]);
  return tipOf(cx, y + up + fh, cz);
}

/** The part of the rect r from a[0] to a[1] of the way along x (`alongX`), or along z. */
function cut(r: Rect, alongX: boolean, [a0, a1]: readonly [number, number]): Rect {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0;
  return alongX ? { ...r, x0: r.x0 + w * a0, x1: r.x0 + w * a1 } : { ...r, z0: r.z0 + d * a0, z1: r.z0 + d * a1 };
}

/** A slot of lit glass up the middle of the raised part's face over the lower roof (`flip`: its low face along the axis), between ys. */
function slot(
  { m, b }: Crowning,
  part: Rect,
  { alongX, flip, ys, light }: { alongX: boolean; flip: boolean; ys: readonly [number, number]; light: number },
): void {
  const mid = cut(part, !alongX, [0.36, 0.64]),
    [lo, hi] = alongX ? [part.x0, part.x1] : [part.z0, part.z1],
    [a0, a1] = flip ? [lo - 0.3, lo + 0.1] : [hi - 0.1, hi + 0.3],
    r: Rect = alongX ? { ...mid, x0: a0, x1: a1 } : { ...mid, z0: a0, z1: a1 };
  m.set(light, Kind.Crown, { seed: b.seed, look: [2.4, ys[0], ys[1] - ys[0], 0.8] }).box(r, ys, { top: true });
}

/**
 * A notched top: one end of the tower carried a few storeys higher than the rest, flush with its walls; on some a part of that end carried
 * higher again, so the top climbs in two steps. A lit one has a slot of lit glass up the raised part's face over the lower roof.
 */
export function notch(c: Crowning): Tips {
  const {
      b,
      top: { t, h },
      k,
      own,
      foot,
    } = c,
    { storey } = STYLES[b.style],
    // (most often along the roof's longer side)
    alongX = t.x1 - t.x0 >= t.z1 - t.z0 === own() < 0.75,
    flip = own() < 0.5,
    share = (f: number): readonly [number, number] => (flip ? [1 - f, 1] : [0, f]),
    part = cut(t, alongX, share(0.38 + own() * 0.26)),
    y1 = h + Math.max(2, Math.round((2 + own() * 3) * k)) * storey,
    two = own() < 0.45,
    more = cut(part, alongX, share(0.42 + own() * 0.2)),
    y2 = y1 + Math.max(1, Math.round((1 + own() * 2) * k)) * storey;
  stage(c, part, [foot, y1]);
  if (c.glow !== undefined) {
    slot(c, part, { alongX, flip, ys: [h, y1 - 0.6], light: c.glow });
  }
  if (two) {
    stage(c, more, [y1, y2]);
  }
  const [x, z] = midOf(two ? more : part);
  return tipOf(x, two ? y2 : y1, z);
}
