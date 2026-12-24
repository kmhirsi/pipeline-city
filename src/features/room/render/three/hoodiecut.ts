// The hoodie's sizes and the way a piece of it is cut and laid on the chair (`hoodiecloth.ts`).
import type * as patternTypes from '@/core/render/three/cloth/pattern';
import { BY, BZ, CL, SL } from './hoodiechair';

// ---- the pattern (a men's M): body 560 wide and 700 long, the armpit 440 up; sleeves 615 long; the hood 365 high ----
export const HW = 280;
export const PIT = 440;
export const TOP = 700;
export const SHO: patternTypes.P2 = [235, 676];
export const NK = 92;
export const BAND = 62;
export const CUFF = 100;
export const BIC = 205;
export const UA = 520;
export const CAP = 615;
export const CUFF_H = 70;
/**
 * The pieces start near their seams, so sewing is a short pull. Each is placed in the garment's own frame (x across, y up the body from the
 * hem, z out of its back): the body a flat tube (its faces `R` off its middle) closed along the shoulders, the sleeves as tubes off the
 * armholes, the hood's halves rising off the neckline and leaning together. `lay` sets that frame face up over the back's top bar, `FOLD`
 * up the body on the bar and the neck toward the seat; let down, the body hangs behind the back by its shoulders, which lie over the bar,
 * and the hood falls behind over the body. A larger `FOLD` moves more of the body to the back: past about 620 its weight pulls the rest
 * off the bar.
 */
export const R = 58;
export const F = HW - (Math.PI * R) / 2;
const FOLD = 600;
/**
 * It is thrown, not laid square: turned `YAW` about the upright through the bar's middle (its west side, the chair's -x, lies further back, so
 * that side's hem hangs about 100 mm lower) and `SHIFT` mm along the bar (to the west, so that shoulder hangs off the bar's end).
 */
const YAW = 0.2,
  SHIFT = -80,
  CY = Math.cos(YAW),
  SY = Math.sin(YAW);
/** The top bar's top in the chair's frame (453 up the back's middle), and the height of the tube's middle as it starts (40 mm over the bar). */
const BAR_Y = BY + 453 * CL,
  BAR_Z = BZ + 453 * SL,
  LIFT = BAR_Y + 40 + R;
export const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
/**
 * It lands bunched, as thrown cloth does: the body is `GATHER` of its width narrower along the bar, and the width it gives up stands in
 * waves `WAVE` mm high (two wave lengths, so the folds differ). The bar's friction holds the gather; under it the folds run down the body.
 * The sleeves (past `HW`) only move in with the body's side.
 */
const GATHER = 0.15,
  K1 = 1 / 23,
  K2 = 1 / 14.5,
  MIX = 0.55,
  WAVE = Math.sqrt((2 * GATHER * (2 - GATHER)) / (K1 * K1 + MIX * MIX * K2 * K2));
const gathered = (x: number): [across: number, up: number] => {
  const ax = Math.abs(x),
    fade = 1 - smooth((ax - (HW - 40)) / 40);
  return [
    x - Math.sign(x) * GATHER * Math.min(ax, HW),
    WAVE * fade * (Math.sin(K1 * x + 0.6) + MIX * Math.sin(K2 * x + 2.1)),
  ];
};
/** The garment's frame in the chair's: z out of its back runs down (face up), up the body runs toward the seat (-z), x turns (a rotation). */
const lay = ([x, y, z]: patternTypes.P3): patternTypes.P3 => {
  const back = FOLD - y,
    [gx, up] = gathered(x);
  return [SHIFT - gx * CY + back * SY, LIFT - z + up, BAR_Z + back * CY + gx * SY];
};
/** A piece with its place in the garment's frame (`place` is that, laid). */
export type Cut = patternTypes.Piece & { local: (x: number, y: number) => patternTypes.P3 };
export const cut = (p: Omit<patternTypes.Piece, 'place'>, local: Cut['local']): Cut => ({
  ...p,
  local,
  place: (x, y) => lay(local(x, y)),
});
/** The points of `p`'s edge `name`. */
export function edgeOf(p: patternTypes.Piece, name: string): patternTypes.Piece['edges'][number]['pts'] {
  const edge = p.edges.find((e) => e.name === name);
  if (!edge) {
    throw new Error(`no edge ${name} on ${p.name}`);
  }
  return edge.pts;
}

/** The mesh's spacing (the bake's `h`) and how far apart its rows stand (outline.ts; the first row is half of that over a piece's foot). */
export const H = 15;
const ROW = (H * Math.sqrt(3)) / 2;
/** How much higher than its rib a band's piece is: two rows of knit. */
export const OVER = 26;
/**
 * A rib band (the hem's, a cuff's) is its own piece, sewn on, with its rows along its free edge, so that edge is straight. Its rib ends on
 * the row line nearest `h` up, a straight line. The piece goes `OVER` higher, in knit: the seam to the piece above then lies in knit, where
 * the smoothing can move the seam's points and nothing shows. The band is not cut narrower: a band shorter than the cloth sewn to it cannot
 * lie flat nor fold still under hard stretch, so the solver shivers it.
 */
export const ribTo = (h: number): Pick<patternTypes.Piece, 'material'> => {
  const line = ROW * (Math.round(h / ROW - 0.5) + 0.5);
  return { material: (_x, y) => (y < line ? 1 : 0) };
};
/**
 * The knit pieces hang, so their folds and their seams run up them: their mesh rows run that way too (`upright`), or each fold would cross
 * the rows and show saw teeth.
 */
export const KNIT: Pick<patternTypes.Piece, 'upright'> = { upright: true };
