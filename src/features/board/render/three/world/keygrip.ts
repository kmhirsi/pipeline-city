// The pointer's hold on a client key (drag3d.ts): the room's key follows it (`room3d/keyhand.ts`), from its depth on the desk to the port's as the
// pointer comes near the port, in front of the case and never in it.
import { Vector3 } from 'three';
import { findById } from '@/core/render/three/pick';
import { CASE } from '@/features/board/render/layout/layout';
import { letGoKey, moveKey, takeKey } from '@/features/room/render/three/room3d/keyhand';
import { PORT_END } from '@/features/room/render/three/room3d/portkey';
import { CASE_FRONT } from '@/features/room/render/three/roomplan';
import type { DragEnv, Point } from '../drag/types';
import { anchorsOf, ndc } from './anchors';
import { idAt } from './pointer';
import type { Scope } from './world';

/** Where a key lines up with the port, how far it keeps off the case, and how high it is carried over the desk at least. */
const LINE_UP = new Vector3(PORT_END.at.x + PORT_END.from.x, PORT_END.at.y, PORT_END.at.z),
  OFF = 600,
  OVER = 300;

/** The point under the pointer at the depth z. */
function under(s: Scope, at: { nx: number; ny: number }, z: number): Vector3 {
  const { camera } = s.stage,
    eye = camera.position,
    way = new Vector3(at.nx, at.ny, 0.5).unproject(camera).sub(eye);
  return eye.clone().addScaledVector(way, (z - eye.z) / Math.min(-1e-6, way.z));
}

/** How far (0 to 1) the pointer is on its way across the screen from `from` to the port. */
function share(s: Scope, at: { nx: number; ny: number }, from: Vector3): number {
  const a = from.clone().project(s.stage.camera),
    b = LINE_UP.clone().project(s.stage.camera),
    [dx, dy] = [b.x - a.x, b.y - a.y],
    k = ((at.nx - a.x) * dx + (at.ny - a.y) * dy) / Math.max(1e-6, dx * dx + dy * dy),
    u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
}

/** The place of a key held at `at`, taken from `from`; `desk`: the height of the desk's top. */
function held(s: Scope, at: { nx: number; ny: number }, { from, desk }: { from: Vector3; desk: number }): Vector3 {
  const z = from.z + (LINE_UP.z - from.z) * share(s, at, from),
    p = under(s, at, z),
    clear = p.x > CASE.x - OFF && z < CASE_FRONT + OFF ? under(s, at, CASE_FRONT + OFF) : p;
  clear.y = Math.max(clear.y, desk + OVER);
  return clear;
}

/** A drop near the USB port is a drop on it (a key is small and the port smaller). */
const onPort = (s: Scope, cx: number, cy: number): boolean => {
  const [a] = anchorsOf(s, 'usb');
  return (
    a !== undefined &&
    Math.hypot(cx - (a.x + a.w / 2), cy - (a.y + a.h / 2)) <= Math.max(36, Math.max(a.w, a.h) / 2 + 16)
  );
};

/** What the drag asks of the scene: what is under a point, whether the machine has it, its box on the screen, the port, and the key in the hand. */
export const keyGrip = (s: Scope): Pick<DragEnv, 'idAt' | 'inMachine' | 'onPort' | 'boxOf' | 'keys'> => ({
  idAt: (cx, cy, raw) => idAt(s, { clientX: cx, clientY: cy }, { raw: raw === true }),
  inMachine: (id) => {
    const { machine } = s.held;
    // (a die's block is `cpu.fetch`: not an object of its own)
    return machine !== null && (findById(machine.root, id) !== null || (id.includes('.') && !id.startsWith('cable.')));
  },
  onPort: (cx, cy) => onPort(s, cx, cy),
  boxOf: (id) => anchorsOf(s, id)[0] ?? null,
  keys: hold(s),
});

/** What the drag asks of a held key. */
function hold(s: Scope): DragEnv['keys'] {
  let from = new Vector3();
  return {
    take: (id) => {
      const { room } = s.held;
      if (room && takeKey(room, id)) {
        from = room.hand?.key.position.clone() ?? from;
      }
    },
    move: ({ cx, cy }: Point, lined) => {
      const { room } = s.held;
      if (room?.heap) {
        const at = ndc(s, { clientX: cx, clientY: cy });
        moveKey(room, lined ? LINE_UP : held(s, at, { from, desk: room.heap.top }), lined);
      }
    },
    letGo: (plugs) => {
      if (s.held.room) {
        letGoKey(s.held.room, plugs);
      }
    },
  };
}
