// The 3D room's plan (pure): depths, the glass wall and its column, the sun's path. The x and y of everything come from the 2D layout (`roomGeo`, `layout.ts`), z is the distance out of the back wall.
/* oxlint-disable import/no-mutable-exports -- live bindings: `setCaseDepth` reassigns them on each layout tier */
import type { Room } from '@/core/render/three/camera';
import type { Rect } from '@/features/board/render/layout/layout';

/** The desk's depth from the wall (about 650 mm at the monitor's scale), and its top's thickness. */
export const DESK_D = 12_000,
  DESK_TOP = 360;
/** The case stands this far from the wall; the board sits on its far panel. */
export const CASE_Z = 2200,
  BOARD_Z = CASE_Z + 260;
/** How deep each case tier is (mini, micro, mid, full tower): the rear fan stands beside the I/O plate, so the bigger fans need a deeper case. */
const SHALLOWEST = 4200;
const CASE_DEPTHS = [SHALLOWEST, 4200, 4500, 4900];
/**
 * The current case's depth and its face toward the viewer; the case fans and a radiator sit centred in that depth, a fan is at most `FAN_MAX` wide.
 * The rear fan's centre `REAR_ZC`: toward the glass, just clear of the I/O plate. Live bindings, as in `layout.ts`: `setCaseDepth` moves them.
 */
export let CASE_D = SHALLOWEST,
  CASE_FRONT = CASE_Z + CASE_D,
  FAN_ZC = CASE_Z + CASE_D / 2,
  FAN_MAX = CASE_D - 600,
  REAR_ZC = BOARD_Z + 1260 + 1060;
/** Point the case's depths at this case tier, whose fans are `fanLen` long (`setLayoutTier` calls it). */
export function setCaseDepth(tier: number, fanLen: number): void {
  CASE_D = CASE_DEPTHS[tier] ?? SHALLOWEST;
  CASE_FRONT = CASE_Z + CASE_D;
  FAN_ZC = CASE_Z + CASE_D / 2;
  FAN_MAX = CASE_D - 600;
  REAR_ZC = BOARD_Z + 1260 + fanLen / 2;
}
export const MONITOR_Z = 3200;

/** The 3D room's clock starts in the early afternoon. */
export const START_HOUR_3D = 14.2;

// ---- the bedroom round the desk: real sizes at the monitor's scale (about 18,700 units a metre; the 2D floor is far closer than a real one) ----
/** The floor (a desk 750 mm high) and the ceiling (2.5 m over the floor), 2D y down. */
export const FLOOR_Y = 20_000,
  CEIL_Y = -26_800;
/**
 * The side walls and the wall behind the viewer (the room is 5.4 m wide and 3.7 m deep). The west wall stands 60 cm further out than the first
 * room's: all of that is glass, and the bench along it has a free place for a second PC (`PC2_SPOT`).
 */
export const WEST_X = -51_220,
  EAST_X = 50_000,
  FRONT_Z = 70_000;
/**
 * The back wall's thickness (its reveal), and the glass wall in it (2D y down): floor-to-ceiling glazing from near the west corner to past the
 * case, from a slot under the ceiling (the head rails' pocket) down to a low upstand (10 cm). The city fills the view behind the desk.
 */
export const WALL_T = 2600;
export const WINDOW: Rect = {
  x: WEST_X + 2400,
  y: CEIL_Y + 900,
  w: 10_400 - (WEST_X + 2400),
  h: FLOOR_Y - 1900 - (CEIL_Y + 900),
};
/**
 * The building's column in the glass wall, behind the monitor's east end: plaster, the whole height. The router's shelf is on it, and low
 * under the desk the mains plate and the ISP's port (`board/render/three/roomwall.ts`).
 */
export const PIER = { x0: -8400, x1: -2700 };
/** The skirting along the walls: how high, and how far out of the wall. */
export const SKIRTING = { h: 1100, d: 110 } as const;
/** The glazing's mullion: the bay west of the column is cut in two. */
export const MULLION_X = (WINDOW.x + PIER.x0) / 2;
/** The top of the room view's framing: the old window head, so the tall glass does not pull the camera back. */
export const VIEW_TOP = -14_000;
/**
 * The bed (its headboard just off the back wall, east of the desk: `head` deep, its top `headTop`; `top`: the mattress's top, 2D y down), the
 * bedside drawer floating on the wall beside it (its top about the mattress's height, `h` tall; the lantern on it, `lamp.dx` in from its west
 * end and `lamp.dz` off its middle, `lamp.r` round and `lamp.h` tall), the bookcase on the west wall, the door near the front.
 */
export const BED = {
  x: 19_500,
  w: 26_500,
  z0: 500,
  z1: 38_000,
  head: 600,
  headTop: FLOOR_Y - 17_500,
  top: FLOOR_Y - 9000,
};
export const NIGHTSTAND = {
  x: 11_400,
  w: 7200,
  z0: 0,
  z1: 6800,
  top: FLOOR_Y - 9300,
  h: 3200,
  lamp: { dx: 2400, dz: -300, r: 1950, h: 3800 },
};
export const BOOKCASE = { x: WEST_X, w: 5600, z0: 8000, z1: 24_000, top: FLOOR_Y - 34_000 };
export const DOOR = { z0: 46_000, z1: 62_000, top: FLOOR_Y - 38_500 };
/** The wall sconce on the west wall north of the door, clear of its architrave: its middle along the wall (z) and its middle at eye height (2D y down). */
export const SCONCE = { z: 43_300, y: FLOOR_Y - 31_800 } as const;
/**
 * The desk chair's place: its seat's middle `dx` from the monitor's, `out` from the desk's front edge, turned by `turn` (0: the sitter
 * faces the glass). It is turned away from the desk toward the bed, as left when the sitter got up: the room's view sees it almost from
 * its side, a little from the front, so its back stands west of the desk's end and covers little of the glass (back on, it was the largest
 * shape in that view). Out far enough
 * that the desk's west leg stands clear of its castors and its seat, and its armrests stay out from under the top (nearer, the leg went
 * through the seat). No further west: its back would hide the lantern on the bench.
 */
export const CHAIR_AT = { dx: -7150, out: 6400, turn: -1.65 } as const;
/**
 * The laptop's place (`laptop/plan.ts` derives all else of it: the camera's view of its screen, its cord): its body's middle `dx` from the
 * monitor's and `z` out of the wall, turned by `turn` toward the chair before the monitor. The west end of the desk, in the desk lamp's pool:
 * west enough that its lid ends before the monitor's west edge in the room's view, clear of the keyboard's mat and of the lamp's base.
 */
export const LAPTOP_AT = { dx: -8560, z: 7300, turn: 0.5 } as const;
/** The room the laptop needs: the felt mat's west end `mat` from the monitor's middle, and the desk lamp's elbow from its base (west and up): west of the lid, or its arm would seem to grow out of the lid. */
export const LAPTOP_ROOM = { mat: -4800, elbow: { x: -2700, y: -6000 } } as const;
/** The notebook's place in front of the mouse: `dx` from the monitor's middle, `z` out of the wall, its turn, and its size (A5). */
export const NOTEBOOK_ASIDE = { dx: 5600, z: 10_400, turn: 1.53, k: 0.84 } as const;
/** The rug beside the bed, under its west side (clear of the desk chair's castors), and its thickness. */
export const RUG = { x0: -8000, x1: 27_000, z0: 15_000, z1: 41_000, h: 300 };
/** Is the floor point (x, z) on the rug? (A thing standing there stands on its top.) */
export const onRug = (x: number, z: number): boolean => x > RUG.x0 && x < RUG.x1 && z > RUG.z0 && z < RUG.z1;
/** The fig in its pot on the floor by the west wall (its leaves reach about 5000 round it). */
export const FIG_AT = { x: WEST_X + 5800, z: 31_500 } as const;
/**
 * The downlight in the ceiling, the desk's overhead cozy light (`light.md`): its middle (x, z), its radius (17 cm across), and the point its
 * beam is aimed at (x, 2D y down, z), on the rug toward the desk. It is west of the case's hinge (the open side panel would shade the board) and
 * far out from the glass: straight over the desk the case's top would shade more than half of what is in the case, here it shades the top third.
 * The upper edge of the beam just clears the case, so the wall over the desk stays dark.
 */
export const DOWNLIGHT = { x: 4000, z: 34_000, r: 1600, aim: { x: 5000, y: FLOOR_Y, z: 26_000 } } as const;
/** The low bench along the glass west of the desk (a stone top at seat height, 40 cm): its ends (x), its back and front (z), its top (2D y down). */
export const BENCH = { x0: WINDOW.x + 1200, x1: -24_600, z0: 400, z1: 6300, top: FLOOR_Y - 7480 };
/** The largest case (the full tower): its width, its height and its depth, as `layout.ts` and `CASE_DEPTHS` have them. */
const TOWER = { w: 12_690, h: 12_100, d: 4900 };
/**
 * The second PC's place on the bench, kept free (nothing is drawn): a full tower as the first one stands, its glass to the room, its ports to the
 * west. Its side panel opens past square (`SWING` in `casedoor.ts`) and stays off the desk. `lead`: the way its plugs and cords take west of it,
 * behind the aloe.
 */
export const PC2_SPOT = {
  x0: BENCH.x1 - 1800 - TOWER.w,
  x1: BENCH.x1 - 1800,
  z0: BENCH.z0 + 600,
  z1: BENCH.z0 + 600 + TOWER.d,
  top: BENCH.top - TOWER.h,
  lead: 1100,
} as const;
/**
 * The paper column lantern on the bench's west end, by the bookcase (the code and the bake keep its first name, the floor lantern): its
 * middle, its paper's radius and height, its legs' height, and the top it stands on (`on`, 2D y down). It is low: its top is at the desk
 * top's height, so it stands under the city in the room's view (as a tall lantern on the floor it stood in front of the glass and hid the
 * city). It stands west of the desk chair's back in that view. It lights the bench, the bookcase's end and the desk's west end.
 */
export const FLOOR_LANTERN = { x: BENCH.x0 + 2300, z: 2600, r: 2100, h: 6400, legs: 900, on: BENCH.top } as const;
/** The aloe on the bench, between the lantern and the second PC's cords: its pot's middle, and the pot's radius. */
export const ALOE_AT = { x: PC2_SPOT.x0 - PC2_SPOT.lead - 1500, z: 4500, r: 1062 } as const;
/** The cable tray hung under the desk top's back edge, behind the monitor: its ends (x), its back and front (z), its top `drop` under the top, `h` deep. */
export const TRAY = { x0: -16_000, x1: -5800, z0: 400, z1: 2600, drop: 400, h: 1500 };
/** The drawer unit under the desk's east end: its west side `in` from the desk's east end, `w` wide. */
export const PED = { in: 7800, w: 7500 };
/**
 * The first rack's place under the desk's east end, where the drawer unit and the backpack are now (nothing is drawn): twelve units, 60 x 60 x 60 cm,
 * its front to the room. Its west side is `in` from the desk's east end: with the full tower's desk it is clear of the column with the wall plates,
 * and a pair of legs in the drawer unit's stead still fits east of it. A smaller case has a shorter desk, and there it covers the plates.
 */
export const RACK_SPOT = { in: 12_640, w: 11_220, z0: 500, z1: 11_720, h: 11_300 } as const;
/** The floating shelf on the east wall past the bed's foot: its ends (z), its top (2D y) and its depth. */
export const SHELF = { z0: 40_000, z1: 55_000, y: -3000, d: 4000 };
/** The world box (y up) the camera's eye keeps to: the room less a margin that keeps the near plane off the walls. */
const EYE_MARGIN = 3600;
export function eyeRoom(): Room {
  const m = EYE_MARGIN;
  return { x0: WEST_X + m, x1: EAST_X - m, y0: -FLOOR_Y + m, y1: -CEIL_Y - m, z0: m, z1: FRONT_Z - m };
}

/** The west side of the backpack against the desk's drawer unit (`geo`: the 2D desk's east end). */
export const packWest = (geo: { desk: { x1: number } }): number => geo.desk.x1 - PED.in - 5000;

/**
 * The furniture the camera's eye keeps out of (world boxes, y up; `keepInside`), each round all of its piece: the bed's body to the duvet's
 * top in three tiers (the duvet falls out past the frame, more toward its hem), its headboard with the pillows; the bedside drawer with the
 * book on it, the lantern; the bookcase
 * with the pothos trailing off it; the fig's leaves; the east shelf with its speaker, plant and vines; the desk's top, its drawer unit and the
 * backpack against it; the bench with the aloe and the lantern on it. `geo`: the 2D desk's ends and top (`roomGeo`). Not the chair (it stands in the views of
 * the desk), nor the case and the monitor (the views are of them).
 */
export function eyeBlocks(geo: { desk: { x0: number; x1: number }; ys: number }): Room[] {
  // a box from 2D: its ends (x), its top and bottom (2D y down), its back and front (z)
  type Ends = readonly [number, number];
  const box = ([x0, x1]: Ends, [top, bottom]: Ends, [z0, z1]: Ends): Room => ({
    x0,
    x1,
    y0: -bottom,
    y1: -top,
    z0,
    z1,
  });
  const fl = FLOOR_Y,
    { x, w, z0, z1 } = BED,
    duvet = BED.top - 1700,
    ns = NIGHTSTAND,
    { lamp } = ns;
  const lx = ns.x + lamp.dx,
    lz = (ns.z0 + ns.z1) / 2 + lamp.dz,
    ped = geo.desk.x1 - PED.in,
    under = geo.ys + DESK_TOP,
    b = BENCH;
  return [
    box([x - 400, x + w + 400], [duvet, fl - 8500], [z0 - 100, z1 + 400]),
    box([x - 1400, x + w + 1400], [fl - 8500, fl - 6500], [z0 - 100, z1 + 700]),
    box([x - 2000, x + w + 2000], [fl - 6500, fl], [z0 - 100, z1 + 2000]),
    box([x, x + w], [BED.headTop, duvet], [z0 - 100, z0 + BED.head + 9300]),
    box([ns.x, ns.x + ns.w], [ns.top - 650, ns.top + ns.h], [ns.z0, ns.z1 + 20]),
    box([lx - lamp.r, lx + lamp.r], [ns.top - lamp.h, ns.top], [lz - lamp.r, lz + lamp.r]),
    box([WEST_X, BOOKCASE.x + BOOKCASE.w + 1100], [BOOKCASE.top - 4000, fl], [BOOKCASE.z0, BOOKCASE.z1 + 800]),
    // (the fig's leaves differ a little from build to build: a wider box)
    box([FIG_AT.x - 5200, FIG_AT.x + 7400], [fl - 27_000, fl], [FIG_AT.z - 6500, FIG_AT.z + 7000]),
    box([EAST_X - SHELF.d - 1000, EAST_X], [SHELF.y - 4000, SHELF.y + 7100], [SHELF.z0, SHELF.z1 + 400]),
    box([geo.desk.x0, geo.desk.x1], [geo.ys, under], [0, DESK_D]),
    box([ped, ped + PED.w], [under, fl], [300, DESK_D - 280]),
    box([packWest(geo), ped], [fl - 9200, fl], [5000, 11_000]),
    box([b.x0 - 400, b.x1 + 400], [b.top, fl], [b.z0 - 100, b.z1 + 400]),
    // (the aloe stands up to 6,000 over the bench's top, the lantern to its legs and its paper)
    box(
      [b.x0 - 400, ALOE_AT.x + 3000],
      [b.top - FLOOR_LANTERN.legs - FLOOR_LANTERN.h - 300, b.top],
      [b.z0 - 100, ALOE_AT.z + 3000],
    ),
  ];
}

/**
 * The sun's direction (world, y up, z out of the wall toward the viewer) at an hour. The glass looks north: the sun rises in the east (+x), a
 * little toward the glass, passes south behind the room (+z), about 50 degrees up at noon, and sets in the west. It never shines in; it lights
 * the faces of the city that look at us, and low in the evening it rakes across them from the west.
 */
export function sunDir(hour: number): [number, number, number] {
  const f = Math.min(1, Math.max(0, (hour - 6) / 14.5)),
    az = 1.75 - 3.5 * f,
    el = 0.85 * Math.sin(Math.PI * f) - 0.04;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

/** The four pieces of a wall from x0 to x1, y0 to y1, with a hole in it. */
export function wallAround({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }, hole: Rect): Rect[] {
  return [
    { x: x0, y: y0, w: hole.x - x0, h: y1 - y0 },
    { x: hole.x + hole.w, y: y0, w: x1 - hole.x - hole.w, h: y1 - y0 },
    { x: hole.x, y: y0, w: hole.w, h: hole.y - y0 },
    { x: hole.x, y: hole.y + hole.h, w: hole.w, h: y1 - hole.y - hole.h },
  ].filter((r) => r.w > 0 && r.h > 0);
}

/** How strong the sun is at an hour: 0 at night, 1 from mid morning to mid afternoon. */
export function daylight(hour: number): number {
  const up = Math.min(1, Math.max(0, (hour - 5.5) / 2.5)),
    down = Math.min(1, Math.max(0, (20.5 - hour) / 2.5));
  return Math.min(up, down);
}
