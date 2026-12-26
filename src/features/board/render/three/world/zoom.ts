// The zoom (board3d.ts): the eye comes toward what is under the pointer, which stays under it. It stops at the machine's face, and goes through
// anything else of the room; the walls stop it.
import { zoomFrom } from '@/core/render/three/freelook';
import { eyeRoom } from '@/features/room/render/three/roomplan';
import { ndc } from './anchors';
import { ROOM_LENS } from './consts';
import { byHand } from './flights';
import { surfaceAt } from './pointer';
import { aspect } from './view';
import type { Scope } from './world';
import type { Aim, At } from './types';

/**
 * Zoom by the factor `k` (above 1 out) toward the point `e` (a wheel notch, or the middle of a pinch). `on`: what the first fingers of a pinch
 * hold; else what is under the pointer now.
 */
export function zoomToward(s: Scope, e: At, { k, on }: { k: number; on: Pick<Aim, 'p' | 'firm'> | null }): void {
  byHand(s, 'wheel');
  const aim = { ...(on ?? surfaceAt(s, e)), at: { ...ndc(s, e), aspect: aspect(s) } };
  s.cam.goal = zoomFrom(s.cam.goal, aim, { k, lens: ROOM_LENS, room: eyeRoom() });
}
