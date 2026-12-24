// What a tower's tops share (`crown.ts` picks one; `tops.ts`, `steps.ts`, `slants.ts`, `tiara.ts`, `masts.ts`, `glassSpire.ts` and
// `watertank.ts` build them): a place on the roof, and the pieces more than one top is made of: the tower's own walls carried on up, a plain block under
// its coping, a wall of louvres, a thin rod. Their types: `crowntypes.ts`.
import { Color } from 'three';
import { STYLES, topOf } from '../plan';
import { inset, Kind, sized, wallsOf, Wide } from './basics';
import { Grille, onWall } from './grille';
import { headLight } from './leds';
import type { Crowning, Span, Tips, Ys } from './crowntypes';
import type { Mass } from './mass';
import type { Building, Rect, V3 } from './types';

/** One tip, over a roof whose corners are free. */
export const tipOf = (x: number, y: number, z: number): Tips => ({ at: [[x, y, z]], open: true });

/** The building's frame colour, turned by k toward another. */
export const toward = (b: Building, hex: number, k: number): Color => new Color(b.frame).lerp(new Color(hex), k);

/** A colour (sRGB hex) as a floodlight's: linear rgb, times k. */
function flood(hex: number, k: number): [number, number, number] {
  const c = new Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

/**
 * A rect l long (along the rect r's longer side) and s deep in r: at u of the way along it, at v of the way across (0 to 1 each). It is cut
 * to r where it is larger.
 */
export function placed(r: Rect, [l, s]: Ys, [u, v]: Ys): Rect {
  const w = r.x1 - r.x0,
    d = r.z1 - r.z0,
    wide = w >= d,
    [pw, pd] = wide ? [Math.min(l, w), Math.min(s, d)] : [Math.min(s, w), Math.min(l, d)],
    [ux, uz] = wide ? [u, v] : [v, u],
    x0 = r.x0 + (w - pw) * ux,
    z0 = r.z0 + (d - pd) * uz;
  return { x0, x1: x0 + pw, z0, z1: z0 + pd };
}

/**
 * The tower's own walls as the next vertices' paint, from ys[0] up to ys[1]: lit from their foot in the crown's light, or in the head's
 * floodlights. Returns the call that fits the bays to a wall of a length (`Mass.box`'s `fit`). `unlit` after them.
 */
export function facade({ m, b, glow }: Crowning, ys: Ys): (len: number) => void {
  const s = STYLES[b.style],
    home = b.style === 'tile' || (b.style === 'band' && topOf(b) < 60),
    head = headLight(b);
  m.set(b.frame, home ? Kind.Home : Kind.Facade, {
    tint: b.tint,
    seed: (b.seed % 997) + b.tiers.length * 0.37,
    look: [s.bay, s.storey, s.win[0], s.win[1]],
    refl: s.refl,
  });
  if (glow !== undefined) {
    // (the pair is turned: the light is strongest at the foot, where its lamps stand, and fades up the wall)
    m.fl = flood(glow, 0.85);
    m.flY = [ys[1] + 3, ys[0]];
  } else if (head) {
    m.fl = head.c;
    m.flY = [head.from, topOf(b)];
  }
  return (len) => {
    m.lk = [len / Math.max(1, Math.round(len / s.bay)), s.storey, s.win[0], s.win[1]];
  };
}

/** A lit crown's metal as the next vertices' paint: pale by day; at night in its floodlights from y up `high`, the strongest at its foot. */
export function floodlit(m: Mass, glow: number, [y, high]: Ys): void {
  m.set(new Color(glow).multiplyScalar(0.6), Kind.Flood, { look: [0, y, high, 0] });
}

/** No floodlight on the next vertices (a roof or a plain piece would read one as a roof's lamp). */
export function unlit(m: Mass): void {
  m.fl = [0, 0, 0];
  m.flY = [0, 0];
}

/** The tower's own walls round the rect r, from ys[0] up to ys[1]. */
export function walls(c: Crowning, r: Rect, ys: Ys): void {
  c.m.box(r, ys, { fit: facade(c, ys) });
  unlit(c.m);
}

/** A stage in the tower's own walls under its roof; near, its coping. */
export function stage(c: Crowning, r: Rect, ys: Ys): void {
  const { m, b, close } = c;
  walls(c, r, ys);
  m.set(0x8a_87_80, Kind.Roof, { seed: b.seed % 991, look: [r.x0, r.x1, r.z0, r.z1] }).top(r, ys[1]);
  if (close) {
    m.set(toward(b, 0xc9_c6_bd, 0.35), Kind.Plain).box(inset(r, -0.16), [ys[1] - 0.32, ys[1] + 0.1]);
    m.ring(inset(r, -0.16), 0.5, ys[1] + 0.1);
  }
}

/** A plain block on the rect r from y0 up to y1 under its top; near, a paler coping proud of its walls. */
export function block(c: Crowning, [r, y0, y1]: Span, paint: Color): void {
  const { m, close } = c;
  m.set(paint, Kind.Plain).box(r, [y0, y1], { top: true });
  if (close) {
    m.set(paint.clone().multiplyScalar(1.16), Kind.Plain).box(inset(r, -0.14), [y1 - 0.26, y1 + 0.06]);
    m.ring(inset(r, -0.14), 0.4, y1 + 0.06);
  }
}

/** Walls of louvres round the rect r from y0 up to y1, in their casing's paint: blades near, their dark mean far off (the shader draws them). */
export function louvres(m: Mass, [r, y0, y1]: Span, paint: Color): void {
  for (const [a, b] of wallsOf(r)) {
    onWall(
      m,
      {
        feet: [
          [a[0], a[2]],
          [b[0], b[2]],
        ],
        ys: [y0, y1],
        out: 0,
      },
      { c: paint, g: Grille.Louvre },
    );
  }
}

/** A thin rod of pale metal from `foot` up `high`, w wide: it holds a pixel's width far off. */
export function rod(m: Mass, [x, y, z]: V3, [high, w]: Ys): void {
  m.set(0x9d_a2_a8, Kind.Plain, { look: [x, 0, z, Wide.Across] }).box(sized([x, z], [w, w]), [y, y + high], {
    top: true,
  });
}
