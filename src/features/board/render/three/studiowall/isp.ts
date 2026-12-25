// The internet provider's port on a wall: its plate with the port the plan arrives on, the plan's name on a paper label, a lamp for each tier of the plan, and
// the patch lead to the router. The studio's wall (studiowall3d.ts) and the room's (`room3d/plates.ts`) show this one model: each gives its plan and its lead's run.
import { Group, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { disposeTree, drum, paint, place, rectBox, SEG } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { ispByTier } from '@/features/network/sim/specs';
import { patchLead } from './lead';
import type * as leadTypes from './lead';
import { ISP, ispPort, MM } from './plan';
import type * as planTypes from './plan';
import { ispPlate, lay } from './plate';

/** A lit lamp: cyan, not so bright that the picture turns it white. */
const NEON = 0x3b_e3_ff,
  LAMP_ON = 0.45;

const glow = (c: number): MeshStandardMaterial =>
  new MeshStandardMaterial({ color: 0x13_15_18, emissive: c, emissiveIntensity: 0, roughness: 0.3 });

/** The lamps along the foot of the plate, one for each tier of the plan. */
function addLamps(root: threeTypes.Group, { isp: t }: planTypes.PlatesPlan): MeshStandardMaterial[] {
  return Array.from({ length: 5 }, (_, k) => {
    const lamp = glow(NEON);
    const at = { x: t.x0 + ISP.w * (0.2 + k * 0.15), y: -(t.y0 + ISP.h * 0.2) };
    root.add(drum({ ...at, z0: t.z - 2, z1: t.z + 14, r: 0.9 * MM, sides: SEG.part }, lamp));
    return lamp;
  });
}

/** The label's size (mm), its middle over the plate's foot (a share of the plate's height), and its sheet's pixels a mm. */
const LABEL = { w: 52, h: 9, up: 0.85, px: 12 } as const;

/** The plan's name on a paper label over the port, as a provider marks its plate. */
function planLabel({ isp: t }: planTypes.PlatesPlan, tier: number): Group {
  const name = ispByTier(tier)?.name ?? '',
    map = paint({ w: LABEL.w * LABEL.px, h: LABEL.h * LABEL.px }, (c, w, h) => {
      c.fillStyle = '#eceae4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d2a36';
      c.font = `600 ${h * 0.62}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name.toUpperCase(), w / 2, h * 0.54, w * 0.92);
    });
  const cx = (t.x0 + t.x1) / 2,
    cy = t.y0 + ISP.h * LABEL.up,
    hw = (LABEL.w * MM) / 2,
    hh = (LABEL.h * MM) / 2;
  const label = rectBox(
    lay({ x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh }),
    t.z - 2,
    t.z + 6,
    mat(0xff_ff_ff, { map, roughness: 0.8 }),
  );
  const g = new Group();
  g.name = 'wall.isp.label';
  g.add(place(label));
  return g;
}

/** What a wall gives the port: where the lead runs for the network it shows, and what it does with each piece built (the room's merges, its reflections). */
export interface IspHost {
  run: (net: planTypes.WallNet) => leadTypes.LeadRun;
  built?: (g: Group) => void;
}

export class IspWall {
  readonly root = new Group();
  /** The plate and its lamps, and the lead: two groups, so a wall can give each an id of its own. */
  readonly face = new Group();
  readonly line = new Group();
  /** The plate with the port of the plan, that port's kind as built, and the plan's label on it. */
  private plate: Group | null = null;
  private kind: ReturnType<typeof ispPort> | null = null;
  private label: Group | null = null;
  private lead: Group | null = null;
  private shown = '';
  private readonly dots: MeshStandardMaterial[];

  constructor(
    private readonly plan: planTypes.PlatesPlan,
    private readonly host: IspHost,
  ) {
    this.dots = addLamps(this.face, plan);
    this.root.add(this.face, this.line);
  }

  /** The plate's port and its label for the plan, a lamp for each of its tiers, and the lead while there are a plan and a router. */
  set(net: planTypes.WallNet): void {
    const key = `${net.router}|${net.isp}`;
    if (key === this.shown) {
      return;
    }
    this.shown = key;
    const kind = ispPort(net.isp);
    if (kind !== this.kind) {
      this.kind = kind;
      this.plate = this.swap(this.plate, ispPlate(this.plan, kind), this.face);
    }
    this.label = this.swap(this.label, net.isp === null ? null : planLabel(this.plan, net.isp), this.face);
    const on = net.router !== null && net.isp !== null;
    this.lead = this.swap(this.lead, on ? patchLead(this.host.run(net), net) : null, this.line);
    for (const [k, m] of this.dots.entries()) {
      m.emissiveIntensity = net.isp !== null && k < net.isp ? LAMP_ON : 0;
    }
  }

  /** `to` in the place of `from`, which is freed. */
  private swap(from: Group | null, to: Group | null, into: Group): Group | null {
    if (from) {
      into.remove(from);
      disposeTree(from);
    }
    if (to) {
      into.add(to);
      this.host.built?.(to);
    }
    return to;
  }
}
