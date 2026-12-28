/* oxlint-disable import/max-dependencies -- the PCs, their far models and their places */
// The PCs that stand go where the game has them (docs/ROOM_PLACES.md): a PC off, carried to another place, keeps its machine. One that waits in Parts does not show.
import type { Stand } from '@/core/render/three/stand';
import { isHusk } from '../far/husk';
import type * as huskTypes from '../far/husk';
import type { Machine3D } from '../machine3d';
import type { PcSpot } from '../machine/spot';
import { standAt } from '../machine/stand';
import { ownsRouter } from './build';
import { carrySeat } from './far';
import type { Held } from './held';
import { placeId, spotFor } from './places';
import { atTiers } from './tiers';
import type { Core } from './world';

const same = (a: Readonly<Stand>, b: Readonly<Stand>): boolean =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1 && a.turn === b.turn;

/** The shadows are drawn again: something heavy moved. */
function moved({ held, stage }: Core, m: Machine3D): void {
  held.cheaps.get(m.root)?.sync();
  stage.shadows.reset();
  for (const l of held.room?.casters ?? []) {
    l.shadow.needsUpdate = true;
  }
  stage.demand.ask();
}

/** Where the PC `id` belongs, when `m` stands elsewhere; null: it stands there, or it has no place in the room. */
function wantedSpot(held: Held, id: number, m: huskTypes.Standing): PcSpot | null {
  if (placeId(id) === null) {
    return null;
  }
  const spot = spotFor(held, id);
  return spot.id === m.spot.id && same(spot.at, m.spot.at) ? null : spot;
}

/** The still PCs go to their places. */
export function movePcs(c: Core): void {
  const { held, stage } = c,
    { room } = held;
  for (const pc of room ? held.others : []) {
    atTiers(pc.at, () => {
      const spot = wantedSpot(held, pc.id, pc.m);
      if (spot && isHusk(pc.m)) {
        // (its cords hang as they did until its machine is built there: `husks.ts`)
        pc.m.standAt(spot);
        carrySeat(held, pc.m);
        stage.shadows.reset();
        stage.demand.ask();
      } else if (spot && room && !isHusk(pc.m)) {
        standAt(pc.m, spot, { s: pc.s, geo: room.geo });
        carrySeat(held, pc.m);
        moved(c, pc.m);
      }
    });
  }
}

/** The PC in focus goes to its place, and the view that was at it goes with it (`followCase`). One in Parts is out of sight. */
export function moveFocused(c: Core): void {
  const { held } = c,
    { room, snap: s } = held;
  for (const m of [held.machine, held.next?.m]) {
    const spot = m && s && room ? wantedSpot(held, held.focus, m) : null;
    if (m && s && room && spot) {
      held.movedFrom = m === held.machine ? m.spot.at : held.movedFrom;
      standAt(m, spot, { s, geo: room.geo });
      carrySeat(held, m); // (its far model may still fade out over it)
      ownsRouter(c, m);
      moved(c, m);
    }
  }
  if (held.machine) {
    held.machine.root.visible = placeId(held.focus) !== null;
  }
}
