// What the board shows and the machine in its place (board3d.ts): Low's cheaper materials on a root, a new machine put in the scene, the
// snapshot as the board shows it, and the room's tiers for it.
import type { Object3D } from 'three';
import { effective, isLow } from '@/app/graphics';
import { cheapMaterials } from '@/core/render/three/cheapmaterials';
import { caseShaded } from '@/core/render/three/caseshade';
import { lowDetail } from '@/core/render/three/detail';
import { LOD_PACE } from '@/core/render/three/partlod';
import type { Machine3D } from '../machine3d';
import { shownPc } from './serverview';
import type { Snapshot } from './types';
import type { Core } from './world';

// (a machine keeps High's materials: its metal reads by reflection and the GPU time is the same, 5.2 ms a board frame at 2560 x 1355.
// It takes the case's shadow on its spot lights in place of the shadow maps Low does not draw, `caseshade.ts`). `asRoom`: a room, not a machine
export const cheap = ({ held }: Core, root: Object3D, asRoom = root === held.room?.root): void => {
  const had = held.cheaps.get(root);
  // (a machine built beside the old one: what the two share lost its shade with the old one, `uncheap`)
  had?.sync();
  if (had || !isLow(effective.peek())) {
    return;
  }
  held.cheaps.set(root, asRoom ? cheapMaterials(root) : caseShaded(root));
};
export const uncheap = ({ held }: Core, root: Object3D): void => {
  held.cheaps.get(root)?.undo();
  held.cheaps.delete(root);
};
const goes = (old: Machine3D): void => {
  old.dispose();
};
/** The zoom at the desk's PC takes the router's shell away to show its board: the room owns the shell. */
export const ownsRouter = ({ held }: Core, m: Machine3D): void => {
  m.onRouterShell = m.spot.id === 'desk' ? (a): void => held.room?.setRouterShell(a) : null;
};
/** Puts `m` in the scene in the machine's place; `free` is given the old one. */
export const install = (c: Core, m: Machine3D, free = goes): void => {
  const { held, stage } = c;
  if (held.machine) {
    // (the side panel stands as the old machine had it: a new build does not shut it and swing it again, as on Build my PC's stage)
    m.takeDoor(held.machine);
    held.machine.onRouterShell = null;
    uncheap(c, held.machine.root);
    stage.scene.remove(held.machine.root);
    free(held.machine);
  }
  if (held.lamps && held.lamps !== held.machine) {
    m.root.remove(m.rgb, m.spill); // (the pair is still on its way from the other PC: `lampStep`)
  } else {
    held.lamps = m;
  }
  held.machine = m;
  if (m.partLod) {
    m.partLod.pace = LOD_PACE;
  }
  ownsRouter(c, m);
  stage.scene.add(m.root);
  cheap(c, m.root);
  stage.demand.ask();
};
/** The game `s` with an empty case. */
export const emptied = (s: Snapshot): Snapshot => ({ ...s, devices: [], cables: [], plugged: null });
/** What the board shows: the snapshot of the PC in focus, or the dev preview's board and case in its place. */
export const current = ({ held }: Core): Snapshot | null => {
  const live = shownPc(held).s ?? held.first,
    { preview } = held;
  return preview && live ? { ...emptied(live), boardTier: preview.board, caseTier: preview.case } : live;
};
/** Tiers with their key now. (The room's parts are built coarser at Low and merged there: a change across the Low line rebuilds it, as the machine's key does.) */
export const atDetail = ({
  tier,
  caseTier,
}: {
  tier: number;
  caseTier: number;
}): {
  tier: number;
  caseTier: number;
  key: string;
} => ({ tier, caseTier, key: `${tier}|${caseTier}|${lowDetail() ? 'low' : 'high'}` });
/** The tiers the room stands at for a snapshot, and its key. */
export const roomAt = (s: ReturnType<typeof current>): ReturnType<typeof atDetail> => {
  const tier = s?.boardTier ?? 0,
    caseTier = Math.max(tier, s?.caseTier ?? tier);
  return atDetail({ tier, caseTier });
};
