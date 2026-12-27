// The pointer's hold on a client key (drag3d.ts): the room's key follows it (`room3d/keyhand.ts`), from its depth on the desk to the port's as the
// pointer comes near the port, in front of the case and never in it.
import { Box3, Vector3 } from 'three';
import { findById } from '@/core/render/three/pick';
import { letGoKey, moveKey, takeKey } from '@/features/room/render/three/room3d/keyhand';
import type { DragEnv, Point } from '../drag/types';
import { anchorsOf, ndc, screenBox } from './anchors';
import { heldAt, lineUp } from './keyplace';
import { idAt } from './pointer';
import { bodyNamed, takesCord } from './serverdrag';
import type { Scope } from './world';

/** A drop near the USB port is a drop on it (a key is small and the port smaller). */
const near = (a: ReturnType<typeof screenBox> | undefined, cx: number, cy: number): boolean =>
  a !== null &&
  a !== undefined &&
  Math.hypot(cx - (a.x + a.w / 2), cy - (a.y + a.h / 2)) <= Math.max(36, Math.max(a.w, a.h) / 2 + 16);
const onPort = (s: Scope, cx: number, cy: number): boolean => near(anchorsOf(s, 'usb')[0], cx, cy);

/** The port of the PC that is not in focus, when the point is on it, and why it takes no key now. */
function otherPort(s: Scope, cx: number, cy: number): ReturnType<DragEnv['otherPort']> {
  const { other } = s.held,
    port = other && findById(other.m.root, 'usb');
  if (!port || !near(screenBox(s, new Box3().setFromObject(port)), cx, cy)) {
    return null;
  }
  return { machine: other.id, why: other.s.plugged ? 'A key is already in its USB port' : null };
}

/** What the drag asks of the scene: what is under a point, whether the machine has it, its box on the screen, the port, and the key in the hand. */
export const keyGrip = (s: Scope): Pick<DragEnv, 'idAt' | 'inMachine' | 'onPort' | 'otherPort' | 'boxOf' | 'keys'> => ({
  idAt: (cx, cy, raw) => bodyNamed(s, idAt(s, { clientX: cx, clientY: cy }, { raw: raw === true })),
  inMachine: (id, cable) => {
    const { machine } = s.held,
      // (a die's block is `cpu.fetch`: not an object of its own)
      block = id.includes('.') && !id.startsWith('cable.');
    return takesCord(id, cable) ?? (machine !== null && (findById(machine.root, id) !== null || block));
  },
  onPort: (cx, cy) => onPort(s, cx, cy),
  otherPort: (cx, cy) => otherPort(s, cx, cy),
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
        moveKey(
          room,
          lined ? lineUp(s, otherPort(s, cx, cy) !== null) : heldAt(s, at, { from, desk: room.heap.top }),
          lined,
        );
      }
    },
    letGo: (plugs) => {
      const { room, other } = s.held;
      if (room) {
        letGoKey(room, plugs);
      }
      if (other) {
        other.stale = true; // (the key may have gone into its port)
      }
    },
  };
}
