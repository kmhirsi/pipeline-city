// The second PC's lines through the room (`benchruns.ts`): the trunk and the raceway its cords go in, its LAN lead to the router's second port, and the switch
// box that gives the one monitor to the PC in focus. Part of the room, at the desk PC's layout; the cords' ends at the PC are the machine's (`machine/bench.ts`).
import { Group } from 'three';
import { mergeWithin } from '@/core/render/three/merge';
import { seeThrough } from '@/core/render/three/pick';
import { benchHolds, RACEWAY_FOOT, secondLan } from './benchruns';
import { holders } from './cableholds3d';
import { LAN_LOOK, shelfPlug } from './machine/lan-ends';
import { videoHole } from './machine/overdesk';
import { runEnd } from './roomruns';
import { switchBox3d } from './switchbox3d';
import { cableMesh, hangPts } from './wires3d';

type Way = ReturnType<typeof secondLan>['pts'];

/** The lines as they stand; `show` lights the switch box's button of the first PC (0) or the second (1). */
export interface BenchLine {
  root: Group;
  show: (nth: number) => void;
  /** The LAN lead's middle, from the router's port to the trunk (null: no router). */
  lan: Way | null;
}

/** The LAN lead from the raceway to the second port of the router of `tier`, and its points from the port down. */
function lanLead(tier: number): { root: Group; pts: Way } {
  const { r } = LAN_LOOK,
    held = secondLan(r, videoHole()),
    plug = shelfPlug(tier, 1, 'rj45'),
    from = plug.strands[0] ?? runEnd(held.pts, 'last');
  const drop = hangPts(runEnd(held.pts, 'last'), from, {
    look: LAN_LOOK,
    env: { planes: [{ n: [0, 0, 1], d: 40 }], solids: [] },
    slack: 1.08,
    extra: 300,
    stiff: 0.4,
    n: 24,
  });
  const pts = [...held.pts, ...drop];
  return {
    root: new Group().add(plug.root, cableMesh(pts, LAN_LOOK), holders(held.holds)),
    pts: [...pts.toReversed(), RACEWAY_FOOT],
  };
}

/** The lines for the router of `router` (null: none, and no LAN lead). */
export function benchLine(router: number | null): BenchLine {
  const { root: sw, buttons } = switchBox3d(),
    root = new Group().add(holders(benchHolds()), sw),
    lead = router === null ? null : lanLead(router);
  if (lead) {
    root.add(lead.root);
  }
  mergeWithin(root);
  // (one of each two shows: they stay out of the merge)
  root.add(...buttons.flat());
  root.traverse(seeThrough);
  root.name = 'second PC lines';
  return {
    root,
    lan: lead?.pts ?? null,
    show: (nth) => {
      for (const [i, [on, off]] of buttons.entries()) {
        if (on && off) {
          on.visible = i === nth;
          off.visible = i !== nth;
        }
      }
    },
  };
}
