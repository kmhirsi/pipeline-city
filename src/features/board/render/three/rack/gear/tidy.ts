// What holds the leads at the rear of a rack in tidy bundles (docs/render/rack.md "The gear"): hook and loop bands round the leads that
// go free behind a short server, round the riser at the west post and round the columns of the power leads. Everything here stands still.
import { Group } from 'three';
import { ARM, LANES } from './arm';
import { chassisOf, oneOf, seatOf, serversOf, wiredOf } from './layout';
import type * as layoutTypes from './layout';
import { block, mat, settled } from './parts';
import type * as partsTypes from './parts';
import { laneZ, rowY, sideX } from './panelleads';
import { COLUMN, DATA_R, POWER_R, columnX, rowZ } from './rearlanes';
import { LEAVE, clipsOf, riserTop } from './rearleads';

/** A band's height, and how far it stands off the leads in it (mm). */
const BAND = { tall: 9, off: 0.9 } as const;
/** How far apart the bands are up the riser. */
const RISE = 118;
/** How far over a server's floor its leads are in their row. */
const CLEAR = 138;

type Ends = readonly [number, number];
/** A band round the leads that go up between these x and z, its foot at `y`. */
const band = ({ x, z, y }: { x: Ends; z: Ends; y: number }, m: partsTypes.Looks['dark']): ReturnType<typeof block> =>
  block({ x, z, y: [y, y + BAND.tall] }, m, 2);

type Cloth = partsTypes.Looks['dark'];

/** The rail from the west rear post to the panel, under the network leads: its foot on the post's flange, and three bands. */
function sideRail(g: Group, plan: layoutTypes.GearPlan, { L, cloth }: { L: partsTypes.Looks; cloth: Cloth }): void {
  const panel = oneOf(plan, 'panel'),
    n = wiredOf(plan).length;
  if (!panel || n === 0) {
    return;
  }
  const foot = seatOf(panel),
    y = rowY(foot, 0),
    off = DATA_R + BAND.off,
    x = [sideX(2), sideX(0)] as const,
    end = laneZ(plan.rack.rail, 0) - 30;
  g.add(
    block({ x: [x[0] - 3, x[1] + 3], y: [y - 3.6, y - 2.4], z: [2, end] }, L.coat, 0.4),
    block({ x: [-240, x[0] - 3.4], y: [y - 3.6, y + 15], z: [2, 3.4] }, L.coat),
    block({ x: [x[0] - 4, x[0] - 3], y: [y - 3.6, y + 15], z: [2, 24] }, L.coat),
  );
  for (const k of [0.2, 0.5, 0.8]) {
    const z = end * k;
    g.add(
      block({ x: [x[0] - off, x[1] + off], y: [y - 4.1, rowY(foot, n - 1) + off], z: [z, z + BAND.tall] }, cloth, 1.6),
    );
  }
}

/** The heights of the riser's bands: over each server's lanes, then evenly up to the panel. `rows`: the servers whose leads are in the bundle there. */
function riserBands(plan: layoutTypes.GearPlan): { y: number; rows: number }[] {
  const panel = oneOf(plan, 'panel'),
    seats = wiredOf(plan).map((s) => seatOf(s)),
    top = riserTop(plan, panel ? seatOf(panel) : 0) - BAND.tall,
    // (over the place where a server's leads have come into their row, under the lanes of the next server)
    out = seats.map((y, j) => ({ y: y + CLEAR, rows: j + 1 })),
    last = seats.at(-1) ?? top;
  for (let y = last + CLEAR + RISE; y < top; y += RISE) {
    out.push({ y, rows: seats.length });
  }
  return out.filter((b) => b.y < top);
}

/** The holders of a rack's rear leads. */
export function tidies(plan: layoutTypes.GearPlan, L: partsTypes.Looks): Group {
  const g = new Group(),
    cloth = mat(0x13_15_18, { roughness: 0.95 }),
    data = DATA_R + BAND.off,
    power = POWER_R + BAND.off,
    servers = serversOf(plan);
  g.name = 'cable holders';
  for (const { y, rows } of riserBands(plan)) {
    g.add(band({ x: [columnX(2) - data, columnX(0) + data], z: [rowZ(rows - 1) - data, rowZ(0) + data], y }, cloth));
  }
  sideRail(g, plan, { L, cloth });
  if (plan.ways.b) {
    // (behind a short server the leads go free from its arm to the post)
    for (const p of servers) {
      const y: Ends = [seatOf(p) + LANES[0] - power, seatOf(p) + LANES[4] + data];
      for (const z of clipsOf(plan.rack.rail - chassisOf(plan, p).d + ARM.outer - ARM.off)) {
        g.add(block({ x: [LEAVE - power, LEAVE + power], y, z: [z - BAND.tall / 2, z + BAND.tall / 2] }, cloth, 2));
      }
    }
  } else {
    const strip = oneOf(plan, 'strip'),
      foot = strip ? seatOf(strip) : 0;
    // (the half rack: the two power leads of each server over the strip go down side by side)
    for (const [j, p] of servers.filter((o) => seatOf(o) > foot).entries()) {
      const [near, far] = [COLUMN.down[j === 0 ? 0 : 2], COLUMN.down[j === 0 ? 1 : 3]],
        z: Ends = [COLUMN.z - power, COLUMN.z + power];
      for (const y of j === 0 ? [4] : [4, -62]) {
        g.add(band({ x: [far - power, near + power], z, y: seatOf(p) + y }, cloth));
      }
    }
  }
  return settled(g);
}
