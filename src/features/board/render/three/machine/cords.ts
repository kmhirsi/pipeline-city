// The cords out of the case, over the room (machine3d.ts): the video cable runs from the board's HDMI port through the desk and up behind the
// monitor's stand into its back (never across the desk in front of the stand); the mains cords (the PC's from the PSU's inlet in the case's rear
// wall, the monitor's from its back) drop through the desk's grommet to the wall socket. A cord that is out lies loose from its device; the monitor's is never out.
// A PC that stands elsewhere has its own three, which come out of the bench's back, a shelf's duct or the trunk along the wall (`cordside.ts`).
import { Group } from 'three';
import { SEG, post } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { pieceOf } from './keep';
import { lanLead } from './lan';
import { monMains, pcMains } from './pcmains';
import { outsideOf } from './outside';
import { GROMMET } from './overdesk';
import { videoCable } from './video';
import type { MachineParts, RoomGeo, Snapshot } from './types';

/** The cords out of the case, one at a time. */
export function* buildRoomCords(m: MachineParts, s: Snapshot, geo: RoomGeo): Generator<void> {
  const o = outsideOf(m, s, geo),
    { dg } = o;
  if (o.side) {
    yield* videoCable(m, o);
    yield* lanLead(m, o);
    yield* pcMains(m, o);
    return;
  }
  // the desk's grommet the cords drop through, behind the case's west side: a moulded rim round a hole wide enough for the three of them
  const at = { x: dg.x, z: dg.z, sides: SEG.bigDisc },
    desk = pieceOf(m, { id: 'desk hole', from: [at, geo.ys] }, () => ({
      root: new Group().add(
        post(
          { ...at, y: geo.ys, r: GROMMET.rim, rTop: GROMMET.rim - 14, h: 14 },
          mat(0x2a_2d_32, { roughness: 0.6, metalness: 0.3 }),
        ),
        post({ ...at, y: geo.ys - 1, r: GROMMET.r, h: 16 }, mat(0x05_06_08, { roughness: 0.9 })),
      ),
    }));
  m.wires.add(desk.root);
  yield* videoCable(m, o);
  yield* lanLead(m, o);
  yield* pcMains(m, o);
  monMains(m, o);
}
