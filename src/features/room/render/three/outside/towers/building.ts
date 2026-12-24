// One building into the city's mass (`rings.ts`): whole, as near the window (its walls, parapet, roof and plant, crown, lights and signs), or
// at Low past `LOW_WHOLE` a plain block with its night pieces only.
import { GRID, rng, STYLES, topOf } from '../plan';
import { Kind } from './basics';
import { balconies, crown } from './crown';
import { ESCAPES, fireEscapes } from './escape';
import { headLight, leds } from './leds';
import type { Mass } from './mass';
import { roofLine } from './parapet';
import { CLOSE, CLUTTER, clutter, FINE, NO_LAMPS } from './roof';
import { signs } from './signs';
import type { Building, Tier } from './types';

/** A tower's head in floodlights (`headLight`), or none. */
type Head = ReturnType<typeof headLight>;

/** A brick front's sash window: its share of its bay across and of its storey up (0.9 m by 1.9 m). */
const SASH = [0.6, 0.6] as const;
/** No wall of a box is blank (the walls in `wallsOf`'s order: toward the window, east, away, west). */
const NO_PARTY = [false, false, false, false] as const;
/** How far east of an avenue's middle line x is (m). */
const pastAvenue = (x: number): number => (((x - GRID.av0) % GRID.px) + GRID.px) % GRID.px;

/**
 * Which walls of a brick building are blank party walls: the lots stand wall to wall along x, so its east and west walls are, unless one
 * is its block's end on the avenue. Most low ones are blank (a walk-up's side has no window); fewer of the tall ones.
 */
function partyWalls(b: Building, t: Tier): readonly boolean[] {
  const pick = rng(b.seed ^ 0xb1_a4),
    share = t.y1 < 45 ? 0.75 : 0.35,
    // (a block's west end is half an avenue east of its avenue's line, its east end half an avenue west of the next)
    east = Math.abs(pastAvenue(t.x1) - (GRID.px - GRID.avenue / 2)) > 1 && pick() < share,
    west = Math.abs(pastAvenue(t.x0) - GRID.avenue / 2) > 1 && pick() < share;
  return [false, east, false, west];
}

/** A tier's walls, each wall's bays stretched to fit it whole, under the head's floodlights. `i`: the tier's place from the foot. */
function walls(m: Mass, b: Building, { t, i, head }: { t: Tier; i: number; head: Head }): void {
  const s = STYLES[b.style],
    brick = b.style === 'tile',
    home = brick || (b.style === 'band' && topOf(b) < 60),
    // a brick front's windows are tall sash windows, two to the style's bay
    bay = brick ? s.bay / 2 : s.bay,
    win = brick ? SASH : s.win,
    blank = brick && b.tiers.length === 1 ? partyWalls(b, t) : NO_PARTY;
  m.set(b.frame, home ? Kind.Home : Kind.Facade, {
    tint: b.tint,
    seed: (b.seed % 997) + i * 0.37,
    look: [bay, s.storey, win[0], win[1]],
    refl: s.refl,
  });
  if (head) {
    m.fl = head.c;
    m.flY = [head.from, topOf(b)];
  }
  let side = 0;
  m.box(t, [t.y0, t.y1], {
    fit: (len) => {
      // (a blank wall's look is its length and its top: the shader has no bay to draw on it, and places its faded sign by them)
      m.lk =
        blank[side++] === true
          ? [len, s.storey, 0, t.y1]
          : [len / Math.max(1, Math.round(len / bay)), s.storey, win[0], win[1]];
    },
  });
  m.fl = [0, 0, 0];
  m.flY = [0, 0];
}

/** A tier's roof that has room for plant: in front of the tier above it (the strip the window sees), or all of it on the top tier. */
function freeOf(b: Building, t: Tier, i: number): Tier {
  const next = b.tiers[i + 1];
  return next ? { ...t, z0: next.z1 + 1 } : t;
}

/**
 * A far building at Low (past `LOW_WHOLE`): each tier a plain box in the facade's look (its walls in its floodlights, as `building`'s) under
 * a flat roof (30 vertices a tier), then only its night pieces: the crown's lights, the LED bands, their corner strips and the signs. No
 * parapet or roof plant (`Mass.lightsOnly` drops the plain pieces). Its crown and its signs are High's own. `away`: from the window (m).
 */
export function block(m: Mass, b: Building, away: number): void {
  const head = headLight(b),
    rand = rng(b.seed);
  for (const [i, t] of b.tiers.entries()) {
    // (the roof's plant draws from the building's stream before the crown does, in `building`: the same draws here, no vertex kept)
    const free = freeOf(b, t, i);
    if (away < CLUTTER && free.z1 - free.z0 > 10) {
      m.dry = true;
      clutter(m, b, { r: free, y: t.y1, rand, fine: away < FINE, close: away < CLOSE });
      m.dry = false;
    }
    walls(m, b, { t, i, head });
    // (a roof, not a facade: its uv is the ground's metres, and a wall's rooms would light on it)
    m.set(0x8a_87_80, Kind.Roof, { seed: b.seed % 991, look: [t.x0, t.x1, t.z0, t.z1] }).top(t, t.y1);
  }
  m.lightsOnly = true;
  crown(m, b, rand);
  leds(m, b);
  signs(m, b, away);
  m.lightsOnly = false;
}

/** A building into `m`, `away` from the window (m). */
export function building(m: Mass, b: Building, away: number): void {
  const rand = rng(b.seed),
    near = away < CLUTTER,
    head = headLight(b);
  for (const [i, t] of b.tiers.entries()) {
    walls(m, b, { t, i, head });
    // the plant on the roof (on a podium, in the strip in front of the shaft, the side the window sees); its lamps light the roof and the
    // parapet too; a flat block's balconies
    const free = freeOf(b, t, i),
      roof = { r: free, y: t.y1, rand, fine: away < FINE, close: away < CLOSE };
    const from = m.vertices,
      lit = near && free.z1 - free.z0 > 10 ? clutter(m, b, roof) : NO_LAMPS;
    roofLine(m, b, { t, i, near, lit, from });
    if (near && b.style === 'band' && b.tiers.length === 1) {
      balconies(m, b, t);
    }
    if (away < ESCAPES && b.style === 'tile' && b.tiers.length === 1) {
      fireEscapes(m, b, t);
    }
  }
  crown(m, b, rand);
  leds(m, b);
  signs(m, b, away);
}
