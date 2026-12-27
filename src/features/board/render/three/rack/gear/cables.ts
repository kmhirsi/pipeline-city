/* oxlint-disable import/max-dependencies -- the leads join their ways, their looks near and far, and their plugs */
// All the leads of a rack (docs/render/rack.md "The gear"): their ways (`rearleads.ts`, `patchleads.ts`, `feedleads.ts`, `uplink.ts`), their skin near and from afar
// (`loom.ts`), their plugs. Only the leads of a device that moved are laid again. A lead that is moved swings and comes to rest (`springStep`, the PC's cables').
import { Group } from 'three';
import { springStep } from '../../plugmotion';
import type * as wiresTypes from '../lens/wires';
import { mm } from '../plan';
import { bent } from './bends';
import type * as bendsTypes from './bends';
import { serversOf } from './layout';
import type * as layoutTypes from './layout';
import type * as leadTypes from './lead';
import { leadsOf } from './leads';
import { Loom } from './loom';
import { FarPlugs } from './farplugs';
import { Plugs } from './plugs';

const NEAR = { rings: 128, sides: 8, step: 0.26 },
  FAR = { rings: 12, sides: 3, step: 0.8 };
/** How far a bend turns between two points of the line that an overlay draws (rad). */
const LIT_STEP = 0.4;
/** The most rings of a lead from afar: the full rack has 53 leads and its budget is small, the half rack has 21. The long way to the room's network keeps all of its bends. */
const MOST = { full: 12, half: 18, uplink: 40 } as const;
/** How fast a swing dies (a second), how far a lead swings for a way of 1 a second (mm), and when it is at rest. */
const SWING = { w: 7, reach: 9, rest: 0.05 } as const;

/** How the arm and the power cords of the server `j` stand. */
const cordKey = ({ cords }: leadTypes.LeadPose, j: number): string => {
  const { aside = 0, off = [0, 0] } = cords?.[j] ?? {};
  return `${aside} ${off.join(' ')}`;
};

/** The leads that can end at a socket of the room. */
const ROOM: ReadonlySet<string> = new Set(['strip a', 'strip b', 'battery in', 'uplink']);

export class RackCables {
  /** The leads and their plugs, near (`root`) and from afar (`far`). */
  readonly root = new Group();
  readonly far = new Group();
  readonly leads: leadTypes.Lead[];
  /** Goes up each time a lead is laid. */
  rev = 0;
  private readonly near: Loom;
  private readonly thin: Loom;
  private readonly blocks: FarPlugs;
  private readonly plugs: Plugs;
  private pose: leadTypes.LeadPose;
  /** The swing of each thing that moves: its place and its speed. */
  private readonly swings = new Map<number | string, { x: number; v: number }>();

  constructor(plan: layoutTypes.GearPlan) {
    this.leads = leadsOf(plan);
    this.pose = { servers: serversOf(plan).map(() => 0), switch: 0, battery: 0 };
    this.root.name = 'rack cables';
    this.near = new Loom(this.leads, NEAR);
    this.thin = new Loom(
      this.leads.map((l) => ({
        ...l,
        r: l.r * 1.25,
        rings: Math.min(
          bent(l.shape(this.pose).way, l.bend, FAR.step).length,
          l.name === 'uplink' ? MOST.uplink : MOST[plan.ways.b ? 'full' : 'half'],
        ),
      })),
      FAR,
    );
    const plugs = this.leads.flatMap((l) => l.shape(this.pose).plugs);
    this.plugs = new Plugs(plugs);
    this.blocks = new FarPlugs(plugs);
    this.far.add(this.thin.mesh, this.blocks.mesh);
    this.root.add(this.near.mesh, this.plugs.root);
    this.lay(() => true);
  }

  /** Lays the leads that `which` names, by the pose now. */
  private lay(which: (l: leadTypes.Lead) => boolean): void {
    let any = false;
    for (const [i, l] of this.leads.entries()) {
      if (which(l)) {
        const { way, plugs } = l.shape(this.pose),
          swung = this.swung(l, way);
        any = true;
        this.near.lay(i, swung);
        this.thin.lay(i, swung);
        for (const set of [this.plugs, this.blocks]) {
          set.put(i * 2, plugs[0]);
          set.put(i * 2 + 1, plugs[1]);
        }
      }
    }
    if (any) {
      this.rev++;
      this.near.done();
      this.thin.done();
      this.plugs.done();
      this.blocks.done();
    }
  }

  /** The middle line of each lead as it lies now, for an overlay that lights it (`../lens/wires.ts`). */
  wires(): wiresTypes.Wire[] {
    return this.leads.map((l) => ({
      name: l.name,
      pts: bent(this.swung(l, l.shape(this.pose).way), l.bend, LIT_STEP).map(([x, y, z]) => [mm(x), mm(y), mm(z)]),
      r: mm(l.r),
    }));
  }

  /** The way with its swing: the corners between its plugs go up and down, the most in the first stretch, which hangs free. */
  private swung(l: leadTypes.Lead, way: readonly bendsTypes.Corner[]): readonly bendsTypes.Corner[] {
    const s = l.moves === null ? undefined : this.swings.get(l.moves);
    if (!s || Math.abs(s.x) < SWING.rest) {
      return way;
    }
    const free = typeof l.moves === 'number' ? 5 : way.length;
    return way.map(([x, y, z, r], i) => [
      x,
      y + (i > 0 && i < free - 1 ? s.x * Math.sin((Math.PI * i) / (free - 1)) : 0),
      z,
      r ?? l.bend,
    ]);
  }

  /** The leads to the room's sockets are laid again, by a plan that has them elsewhere. */
  reach(plan: layoutTypes.GearPlan): void {
    const there = new Map(leadsOf(plan).map((l) => [l.name, l]));
    for (const [i, l] of this.leads.entries()) {
      this.leads[i] = ROOM.has(l.name) ? (there.get(l.name) ?? l) : l;
    }
    this.lay((l) => ROOM.has(l.name));
  }

  /** The devices stand like this now; `dt`: the seconds since the last call, for the swing. */
  to(pose: leadTypes.LeadPose, dt = 0): void {
    const was = this.pose,
      moved = new Set<number | string>();
    const move = (key: number | string, a: number, b: number): void => {
      const s = this.swings.get(key) ?? { x: 0, v: 0 },
        push = dt > 0 ? (b - a) / dt : 0;
      if (a !== b || Math.abs(s.x) >= SWING.rest || Math.abs(s.v) >= 1) {
        // (what moves pulls the lead after it: the spring's goal is behind the way)
        [s.x, s.v] = springStep(s, { goal: -push * SWING.reach, w: SWING.w }, dt);
        this.swings.set(key, s);
        moved.add(key);
      }
    };
    for (const [j, out] of pose.servers.entries()) {
      move(j, was.servers[j] ?? 0, out);
      if (cordKey(was, j) !== cordKey(pose, j)) {
        moved.add(j);
      }
    }
    move('switch', was.switch, pose.switch);
    move('battery', was.battery, pose.battery);
    this.pose = { ...pose, servers: [...pose.servers] };
    if (moved.size > 0) {
      this.lay((l) => l.moves !== null && moved.has(l.moves));
    }
  }

  dispose(): void {
    this.near.dispose();
    this.thin.dispose();
    this.plugs.dispose();
    this.blocks.dispose();
  }
}
