// A tier's roof line (`building.ts`): the parapet round its roof and the gravel inside it, and what caps the parapet: a low brick building's
// cornice, a stone coping, or a slim metal cap.
import { Color } from 'three';
import { STYLES } from '../plan';
import { inset, Kind } from './basics';
import type { Mass } from './mass';
import { relight } from './relight';
import { NO_LAMPS, PARAPET } from './roof';
import { flashing } from './roofing';
import type { Building, Rect, RoofLamps, Tier } from './types';

/** A tier's roof line to make: the tier, its place from the foot, whether it is near; the roof's lamps, and the mass's first vertex of this roof's things. */
interface Edge {
  t: Tier;
  i: number;
  near: boolean;
  lit: RoofLamps;
  from: number;
}

/** A parapet's inner face and its top take the street's light over the roof's edge at night (`shaderRoof.ts` knows them by this). */
const RIM = { refl: 0.5 } as const;
/** A tile of a roof's floor is this wide at most (m), where the roof has more than two lamps: each tile takes its own (`relight.ts`). */
const TILE = 9;

/** A roof's floor r at height y, whole or (`tiles`) in tiles: the shader paints it by the ground's metres, so a tile's edge does not show. */
function floorOf(m: Mass, [r, y]: readonly [r: Rect, y: number], tiles: boolean): void {
  const nx = tiles ? Math.ceil((r.x1 - r.x0) / TILE) : 1,
    nz = tiles ? Math.ceil((r.z1 - r.z0) / TILE) : 1,
    dx = (r.x1 - r.x0) / nx,
    dz = (r.z1 - r.z0) / nz;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      m.top(
        {
          x0: r.x0 + i * dx,
          x1: i === nx - 1 ? r.x1 : r.x0 + (i + 1) * dx,
          z0: r.z0 + j * dz,
          z1: j === nz - 1 ? r.z1 : r.z0 + (j + 1) * dz,
        },
        y,
      );
    }
  }
}

/** The parapet round a tier's roof, the gravel inside it (`tiles`: in tiles), and near, its flashing. The parapet's colour. */
function parapet(m: Mass, b: Building, { t, near, tiles }: { t: Tier; near: boolean; tiles: boolean }): Color {
  const frame = new Color(b.frame).multiplyScalar(b.style === 'glass' ? 1 : 0.92);
  m.set(frame, Kind.Plain).box(t, [t.y1, t.y1 + PARAPET]);
  m.set(frame, Kind.Plain, RIM).box(inset(t, 0.3), [t.y1, t.y1 + PARAPET], { inward: true });
  m.set(frame.clone().multiplyScalar(1.15), Kind.Plain, RIM).ring(t, 0.3, t.y1 + PARAPET);
  const floor = inset(t, 0.3);
  m.set(0x8a_87_80, Kind.Roof, { seed: b.seed % 991, look: [floor.x0, floor.x1, floor.z0, floor.z1] });
  floorOf(m, [floor, t.y1], tiles);
  if (near) {
    flashing(m, floor, { y: t.y1, h: 0.32 });
  }
  return frame;
}

/** A brick walk-up's cornice paints (pressed metal: brown, black, a dull green, a cream), and the height under which a brick building has one (m). */
const CORNICES = [0x3b_2a_22, 0x1c_1b_1a, 0x2c_3a_30, 0x8d_84_70, 0x5a_3a_2c] as const,
  CORNICE_UNDER = 36;

/**
 * A low brick building's cornice on its street and yard walls (not over its party walls): a deep band that stands out under the roof line,
 * a frieze under it.
 */
function cornice(m: Mass, b: Building, t: Tier): void {
  const paint = CORNICES[b.seed % CORNICES.length] ?? CORNICES[0],
    top = t.y1 + PARAPET,
    // (a hair wider than the walls, so its ends do not lie in the party walls' planes)
    along = (out: number): Tier => ({ ...t, x0: t.x0 - 0.02, x1: t.x1 + 0.02, z0: t.z0 - out, z1: t.z1 + out });
  m.set(paint, Kind.Plain).box(along(0.55), [top - 0.55, top + 0.1]);
  m.top({ ...along(0.55), z0: t.z1 - 0.3 }, top + 0.1);
  m.top({ ...along(0.55), z1: t.z0 + 0.3 }, top + 0.1);
  m.set(new Color(paint).multiplyScalar(0.8), Kind.Plain).box(along(0.22), [top - 1.35, top - 0.55]);
}

/**
 * What caps a tier's parapet: a low brick building's cornice; an office grid's or a taller brick block's stone coping (and the grid's string
 * course over its shop fronts); any other's slim metal cap. `i`: the tier's place from the foot; `frame`: the parapet's colour.
 */
function cap(m: Mass, b: Building, { t, i, frame }: { t: Tier; i: number; frame: Color }): void {
  if (b.style === 'tile' && b.tiers.length === 1 && t.y1 < CORNICE_UNDER) {
    cornice(m, b, t);
  } else if (b.style === 'grid' || b.style === 'tile') {
    const s = STYLES[b.style],
      stone = b.style === 'grid' ? new Color(b.frame).multiplyScalar(1.06) : new Color(0xb5_aa_94),
      out = 0.25;
    m.set(stone, Kind.Plain).box(inset(t, -out), [t.y1 + PARAPET - 0.75, t.y1 + PARAPET + 0.12]);
    m.set(stone, Kind.Plain, RIM).ring(inset(t, -out), out + 0.3, t.y1 + PARAPET + 0.12);
    m.set(stone, Kind.Plain);
    if (i === 0 && t.y1 > s.storey * 2 && b.style === 'grid') {
      m.box(inset(t, -0.18), [s.storey - 0.35, s.storey]);
      m.ring(inset(t, -0.18), 0.18, s.storey);
    }
  } else {
    const metal = frame.clone().lerp(new Color(0xb4_b9_be), 0.5);
    m.set(metal, Kind.Plain).box(inset(t, -0.12), [t.y1 + PARAPET - 0.25, t.y1 + PARAPET + 0.05]);
    m.set(metal, Kind.Plain, RIM).ring(inset(t, -0.12), 0.42, t.y1 + PARAPET + 0.05);
  }
}

/**
 * A tier's roof line after its roof's things: the parapet, the floor and the cap in the roof's lamps (`lit`); then each face made since
 * vertex `from` (the roof's things too) takes the two lamps nearest to it. A roof with more than two lamps has its floor in tiles.
 */
export function roofLine(m: Mass, b: Building, { t, i, near, lit, from }: Edge): void {
  m.lamps(lit);
  cap(m, b, { t, i, frame: parapet(m, b, { t, near, tiles: (lit.all?.length ?? 0) > 2 }) });
  m.lamps(NO_LAMPS);
  relight(m, from, lit.all);
}
