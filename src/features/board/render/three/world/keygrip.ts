// The pointer's hold on a client key (drag3d.ts): the room's key follows it (`room3d/keyhand.ts`), from its depth on the desk to the port's as the
// pointer comes near the port, in front of the case and never in it.
import { Vector3 } from 'three';
import { findById } from '@/core/render/three/pick';
import { letGoKey, moveKey, takeKey } from '@/features/room/render/three/room3d/keyhand';
import type { DragEnv, Point } from '../drag/types';
import { anchorsOf, ndc } from './anchors';
import { heldAt, lineUp } from './keyplace';
import { idAt } from './pointer';
import type { Scope } from './world';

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
        moveKey(room, lined ? lineUp(s) : heldAt(s, at, { from, desk: room.heap.top }), lined);
      }
    },
    letGo: (plugs) => {
      if (s.held.room) {
        letGoKey(s.held.room, plugs);
      }
    },
  };
}
