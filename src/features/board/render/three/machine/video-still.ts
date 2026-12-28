// The video cable's part that never moves (machine3d.ts, the video cable): from the monitor to where the player's end begins; a PC off the desk has its own (`cordside.ts`).
import { Group } from 'three';
import { sideRise } from './cordside';
import { pieceOf } from './keep';
import { monitorRun, stageRun } from './monitor-run';
import type { MachineParts, Object3D, Outside } from './types';

/** The run that never moves: the room's (`monitorRun`), or on the stage the one from its own monitor to the hole (`stageRun`). */
export const monitorEnd = (m: MachineParts, o: Outside): Object3D =>
  o.side
    ? sideRise(m, o.side.cords.video, { id: 'video', look: o.video })
    : pieceOf(
        m,
        {
          id: 'video at the monitor',
          from: [o.dg, o.deskTop, o.under, o.video, o.room, o.mp, o.seats.video, o.w?.monitor.video],
        },
        () => ({ root: o.w ? stageRun(new Group(), o, o.w.monitor.video) : monitorRun(new Group(), o) }),
      ).root;
