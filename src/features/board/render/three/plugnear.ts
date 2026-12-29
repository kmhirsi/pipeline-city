// The cable a point on the screen means, in the game's machine view (`world/pointer.ts`) and on Build my PC's stage (`buildstage/pointer.ts`): the one
// the ray meets, or the plug nearest the pointer within a thumb's reach (a loose plug is small and lies among parts, a seated one is a few pixels).
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { INERT_REGIONS } from '@/app/hover';
import { OUTSIDE } from '@/features/board/sim/cableList';
import type { CableSnap } from '@/worker/game/types';
import type * as cablegeom3dTypes from './cablegeom3d';
import { isPanelId } from './casetray3d';
import type { Machine3D } from './machine3d';

/** How near (px) the pointer must be to a plug to mean it: over nothing else that a click means, and to a seated one over a part or another cable. */
const GRAB_PX = 24,
  SEATED_PX = 12;
/** The plugs' places on the screen hold this long (ms): they fall and the camera moves. */
const HOLD_MS = 120;

interface Machine extends Pick<Machine3D, 'cableGroup' | 'isHeldBack' | 'doorOpen' | 'doorT'> {
  /** `engage`: how far the plug comes out of its socket, along the axis. */
  rig: (id: string) => { seat: Pick<cablegeom3dTypes.Seat, 'at' | 'axis'>; engage: number } | null;
}

/** Can the pointer reach into the case: its side panel is open, or it has none? */
const isOpen = (m: Machine): boolean => m.doorOpen || m.doorT === null;

/** What a search reads: the machine and its cables, the view, and a key that changes when the plugs may have moved. */
export interface PlugView {
  machine: Machine | null;
  cables: readonly Pick<CableSnap, 'id' | 'connected'>[];
  camera: threeTypes.Camera;
  /** The camera as the machine's own points have it, when the machine does not stand at the origin (`Stage.near`). */
  near?: threeTypes.Camera;
  canvas: { getBoundingClientRect: () => Pick<DOMRect, 'left' | 'top' | 'width' | 'height'> };
  key: string;
}

interface Pt {
  x: number;
  y: number;
}

/** A plug on the screen. */
interface PlugSpot extends Pt {
  id: string;
  seated: boolean;
}

/** Is this a cable's plug (`userData.plug`: `true`, or the kind of plug)? */
const isPlug = (tag: unknown): boolean => tag === true || (typeof tag === 'string' && tag !== '');

/** The middle of a loose cable's plug (of the cable, when it has none); null when it is not built. */
function loosePlug(m: Machine, id: string): Vector3 | null {
  const g = m.cableGroup(id);
  let plug: threeTypes.Object3D | null = null;
  g?.traverse((o) => {
    if (!plug && isPlug(o.userData['plug'])) {
      plug = o;
    }
  });
  const o: threeTypes.Object3D | null = plug ?? g;
  if (!o) {
    return null;
  }
  o.updateWorldMatrix(true, true);
  return new Box3().setFromObject(o).getCenter(new Vector3());
}

/** The plugs as the screen has them: with the side panel shut only the cords outside the case count. */
function spots(m: Machine, { cables, camera, near = camera, canvas }: PlugView): PlugSpot[] {
  const r = canvas.getBoundingClientRect(),
    out: PlugSpot[] = [];
  camera.updateMatrixWorld();
  for (const { id, connected } of cables) {
    const rig = m.rig(id);
    if (!rig || m.isHeldBack(id) || (!isOpen(m) && !OUTSIDE.has(id))) {
      continue;
    }
    const p = connected ? new Vector3(...rig.seat.at).project(near) : loosePlug(m, id)?.project(camera);
    if (p && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) {
      out.push({
        id,
        x: r.left + ((p.x + 1) / 2) * r.width,
        y: r.top + ((1 - p.y) / 2) * r.height,
        seated: connected,
      });
    }
  }
  return out;
}

/** The sockets on the board that their seated plug covers: the socket's id means its cable. */
const SOCKET_CABLE: Readonly<Record<string, string>> = { atx: 'atx', cpw: 'cpu' };

/** The cable the ray's id `top` means: the cable itself, or the one seated in the socket. */
function cableOf(top: string | null, cables: PlugView['cables']): string | null {
  if (top?.startsWith('cable.') === true) {
    return top.slice(6);
  }
  const id = SOCKET_CABLE[top ?? ''];
  return id !== undefined && cables.some((c) => c.id === id && c.connected) ? id : null;
}

/** What lies behind the parts: a click there means no thing of its own, so a plug near it wins from further off. */
const GROUND: ReadonlySet<string> = new Set(['board', 'case', ...INERT_REGIONS]);
const isGround = (top: string | null): boolean => top === null || GROUND.has(top);

/** A seated plug that is shorter than this on the screen (px, as seen from its side) is too far away to be a thing to pull: the drag there moves the view. */
const PULL_PX = 9;

/** How far `p` is from the line from `a` to `b`. */
function fromLine(p: Pt, a: Pt, b: Pt): number {
  const [x, y] = [b.x - a.x, b.y - a.y],
    k = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / Math.max(1e-6, x * x + y * y)));
  return Math.hypot(p.x - a.x - x * k, p.y - a.y - y * k);
}

/**
 * Is the client point `p` on the seated plug of the cable `id` itself, so that a drag from it pulls the plug? Anywhere else on the cable, on a part in front of it, or
 * from far away the same drag moves the view. `top`: the id the ray meets there, the backdrops too.
 */
export function onPlug(
  { machine, camera, near = camera, canvas }: PlugView,
  id: string,
  at: { p: Pt; top: string | null },
): boolean {
  const { p, top } = at,
    rig = machine?.rig(id),
    clear = isGround(top) || top?.startsWith('cable.') === true || SOCKET_CABLE[top ?? ''] === id;
  if (!rig || !clear) {
    return false;
  }
  camera.updateMatrixWorld();
  const r = canvas.getBoundingClientRect(),
    seat = new Vector3(...rig.seat.at),
    // (to the right of the eye)
    side = new Vector3(1, 0, 0).transformDirection(near.matrixWorld),
    onScreen = (v: Vector3): Pt => {
      const q = v.clone().project(near);
      return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height };
    },
    a = onScreen(seat),
    b = onScreen(seat.clone().addScaledVector(new Vector3(...rig.seat.axis), rig.engage)),
    big = onScreen(seat.clone().addScaledVector(side, rig.engage));
  return Math.hypot(big.x - a.x, big.y - a.y) >= PULL_PX && fromLine(p, a, b) <= SEATED_PX;
}

export class PlugFinder {
  private at = -Infinity;
  private key = '';
  private list: PlugSpot[] = [];

  /** The cable whose plug is nearest `p` (client px), a loose one within `loose` px and a seated one within `seated` px, or null. */
  private near(v: PlugView & { machine: Machine }, p: Pt, reach: { loose: number; seated: number }): string | null {
    const now = performance.now(),
      key = `${v.key}|${isOpen(v.machine)}`;
    if (now - this.at > HOLD_MS || this.key !== key) {
      this.at = now;
      this.key = key;
      this.list = spots(v.machine, v);
    }
    let best: string | null = null,
      d = Infinity;
    for (const s of this.list) {
      const k = Math.hypot(s.x - p.x, s.y - p.y);
      if (k <= Math.min(d, s.seated ? reach.seated : reach.loose)) {
        d = k;
        best = s.id;
      }
    }
    return best;
  }

  /**
   * The cable the client point `p` means (its kind), or null. `top`: the id the ray meets there. On a cable the nearest seat still wins: fan headers
   * lie 11 px apart, so the ray may meet the neighbour. A seated plug reaches less far over a part, so that the part beside it can be clicked. Inside the case only with the side panel open; a cord outside it at any time. The case's
   * own leads are inert (nothing to pick).
   */
  cableAt(v: PlugView, p: Pt, top: string | null): string | null {
    const { machine } = v;
    if (!machine) {
      return null;
    }
    const ray = cableOf(top, v.cables),
      reach = { loose: ray === null ? GRAB_PX : SEATED_PX, seated: isGround(top) ? GRAB_PX : SEATED_PX },
      kind = this.near({ ...v, machine }, p, reach) ?? ray;
    return kind !== null && kind !== '' && (isOpen(machine) || OUTSIDE.has(kind)) && !isPanelId(kind) ? kind : null;
  }
}
