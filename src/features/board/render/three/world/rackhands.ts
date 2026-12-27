/* oxlint-disable import/max-dependencies -- the one door between the world and the hands of the racks */
// The hands on the servers of the racks (docs/render/rack.md "The hands"): each server follows what the game has in it, one movement after the other
// (`rack/heldserver.ts`); the one in view answers the pointer (`rack/grips.ts`). A part of the racks' own chunk (`rackmodels.ts`).
import { Quaternion, Vector3 } from 'three';
import type * as threeTypes from 'three';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { placeOf } from '../rack/fits';
import type * as gearlistTypes from '../rack/gearlist';
import type * as handpartsTypes from '../rack/handparts';
import { HeldServer } from '../rack/heldserver';
import { mm } from '../rack/plan';
import { STEPS, stepsBefore } from '../rack/poses';
import type { Rack } from '../rack/rack';
import type { Server } from '../rack/server';
import { sightBox } from '../rack/sights';
import type * as sightsTypes from '../rack/sights';

export type Opener = handpartsTypes.Opener;
export type Row = handpartsTypes.Row;
export type Sight = sightsTypes.Sight;

/** A rack, its servers from the foot up, and whether the camera sees it. */
interface Standing {
  id: 'half' | 'full';
  rack: Rack;
  list: readonly gearlistTypes.Gear[];
  seen: boolean;
}
/** The half rack's way out, and whether the view stands at its rear. */
interface Rolled {
  u: number;
  to: number;
  rear: boolean;
}

/** Why a step is not for a server that runs. */
const RUNS: Readonly<Partial<Record<Opener, string>>> = {
  guide: 'Switch the server off first: the air guide stays on while it runs.',
  riser: 'Switch the server off first: the cards stay in while it runs.',
};

/** Board space, laid flat in the server. */
const LAID = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
/** How far off its place a part that the player brings waits (mm): along this way of the server's frame. */
const WAY: Readonly<Partial<Record<Row, readonly [number, number, number]>>> = {
    caddy: [0, 0, 110],
    psu: [0, 0, -150],
  },
  OVER = [0, 130, 0] as const;

/** The kind of part that a slot takes; null: none that the model shows. */
const rowOf = (slot: string): Row | null => placeOf(slot)?.row ?? null;

/** Where the half rack goes: it rolls with its servers in, so one that is out goes back first; the view at its rear shuts them. */
function rollTo(its: readonly HeldServer[], rear: boolean): 0 | 1 {
  if (rear) {
    for (const { hands } of its) {
      hands.shutAll();
    }
  }
  return (rear || its.some(({ hands }) => hands.rear)) && its.every(({ hands }) => hands.pose.slide === 0) ? 1 : 0;
}

export class RackHands {
  readonly rowOf = rowOf;
  private readonly held = new Map<Server, HeldServer>();
  /** The server in view. */
  private mine: HeldServer | null = null;
  private named: Snapshot | null = null;

  /** Does a part of a server move now? */
  get moving(): boolean {
    return [...this.held.values()].some((h) => h.hands.moving);
  }

  /** The kind of part that is changed now in the server in view; null: none. */
  get row(): Row | null {
    return this.mine?.hands.row ?? null;
  }

  /** Has a part of it started its way in since the last time? The copy in the player's hand goes then. */
  arrived(): boolean {
    const came = this.mine?.came === true;
    if (this.mine) {
      this.mine.came = false;
    }
    return came;
  }

  /** Is this open on the server in view, or on its way? */
  isOpen(step: Opener): boolean {
    return this.mine?.hands.isOpen(step) === true;
  }

  /** Opens this on the server in view, and what is in its way. Returns why not, or null. */
  open(step: Opener): string | null {
    const { mine } = this;
    if (mine?.on === true && [...stepsBefore(step, mine.server.plan), step].some((s) => !STEPS[s].live)) {
      return RUNS[step] ?? 'Switch the server off first.';
    }
    mine?.hands.open(step);
    return null;
  }

  shut(step: Opener): void {
    this.mine?.hands.shut(step);
  }

  /** The last thing that was opened goes back. False: all is shut. */
  back(): boolean {
    return this.mine?.hands.back() === true;
  }

  /** All that the player opened goes back. */
  shutAll(): void {
    this.mine?.hands.shutAll();
  }

  /** The player holds a part for this slot (null: none): its server opens for it. Returns the row it goes in. */
  ready(slot: string | null): Row | null {
    const row = slot === null ? null : rowOf(slot);
    this.mine?.hands.ready(row);
    return row;
  }

  /** Where a part for this slot of the server in view waits before it goes in, with the server open for it, and how what is built in board space stands there. */
  seat(slot: string): { at: threeTypes.Vector3; turn: threeTypes.Quaternion } | null {
    const box = this.mine?.grips.boxOf(slot),
      row = rowOf(slot);
    if (!box || !this.mine || !row) {
      return null;
    }
    const turn = this.mine.server.root.getWorldQuaternion(new Quaternion()),
      off = new Vector3(...(WAY[row] ?? OVER)).multiplyScalar(mm(1)).applyQuaternion(turn),
      stands = row === 'caddy' || row === 'psu' || row === 'fan';
    return { at: box.getCenter(new Vector3()).add(off), turn: stands ? turn : turn.multiply(LAID) };
  }

  /** The room in the world that a view of the server in view shows; null: none is in view. */
  sight(sight: Sight): threeTypes.Box3 | null {
    return this.mine && sightBox(this.mine.server, sight);
  }

  /** `server` is in view: its places answer the pointer, by the ids of its snapshot; the one before shuts. */
  focus(server: Server | null, s: Snapshot | null): void {
    const held = (server && this.held.get(server)) ?? null;
    if (this.mine !== held) {
      this.mine?.hold(false);
      held?.hold(true);
      this.mine = held;
      this.named = null;
    }
    if (held) {
      if (s !== this.named) {
        this.named = s;
        held.grips.name((slot) => s?.devices.find((d) => d.slot === slot)?.id ?? slot);
      }
      held.grips.show(held.hands.pose, held.hands.cords);
    }
  }

  /** `dt` seconds go by at the racks. Returns whether something moved. */
  step(
    dt: number,
    racks: readonly Standing[],
    { machines, roll }: { machines: readonly MachineSummary[]; roll: Rolled },
  ): boolean {
    let moved = false;
    const here = new Set<Server>();
    for (const at of racks) {
      const its = this.follow(at, machines),
        half = at.id === 'half';
      if (half) {
        roll.to = rollTo(its, roll.rear);
      }
      const place = { front: !half || (roll.u === 0 && roll.to === 0), rear: !half || roll.u === 1 };
      for (const held of its) {
        here.add(held.server);
        moved = held.move(dt, place) || moved;
      }
    }
    for (const server of this.held.keys()) {
      if (!here.has(server)) {
        this.held.delete(server);
      }
    }
    return moved;
  }

  /** The servers of a rack that the game has, told what is in them now. */
  private follow({ rack, list, seen }: Standing, machines: readonly MachineSummary[]): HeldServer[] {
    const { servers } = rack;
    return list.flatMap(({ machine }, k) => {
      const server = servers[k],
        m = machines.find((x) => x.id === machine);
      if (!server || m?.rack?.parts === undefined) {
        return [];
      }
      const held = this.held.get(server) ?? new HeldServer(server, rack, m);
      this.held.set(server, held);
      held.tell(m, seen || held === this.mine);
      return [held];
    });
  }
}
