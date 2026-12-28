/* oxlint-disable import/max-dependencies -- every kind of flight, with the places it goes to */
// The camera's flights (board3d.ts): to a view, to the room, the board, the die and the first graphics card's die; a flight cut short, and
// the dev-only jump.
import { hover } from '@/app/hover';
import { snapshot } from '@/app/store';
import { fitRect } from '@/core/render/three/camera';
import { cardOrigin } from '@/core/render/accelart';
import { gpuPlan, moveRect } from '@/features/gpu/render/gpulayout';
import { getSpec } from '@/features/board/sim/specs';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { FLAT } from './consts';
import { heldAngles } from './eyebox';
import { aspect, atPc, boardView, caseView, cpuView, inRoom, overview } from './view';
import type { OrbitView, Scope } from './types';

/** Any flight, cut or input ends the dev-only unclamped view. */
export const cancelFlight = ({ cam }: Scope): void => {
  cam.unclamped = false;
  const p = cam.pending;
  cam.pending = null;
  p?.(false);
};
/** How a flight goes from a view the hand left anywhere in the room (`Cam.hand`): as fast as one between framed views (`stepView`). */
const FREE_FLIGHT = 0.16;
/** A flight that turns the eye further than this (rad) goes free: round the target's own place its eye would go through the walls. */
const ABOUT = 1.3;
/** How the eye follows the hand: a drag and a turn closely, a wheel's notches and a walk's start and stop a little softer. */
const FOLLOW = { drag: 0.045, wheel: 0.09, walk: 0.09 };

/** Is this a view a flight between framed views passes: does the room leave it as it is? */
const framed = (s: Scope, v: OrbitView): boolean => {
  const c = heldAngles(s.held, v),
    k = inRoom(s, c, false);
  return (
    Math.abs(c.yaw - v.yaw) + Math.abs(c.pitch - v.pitch) < 1e-6 &&
    Math.abs(k.height / v.height - 1) < 0.01 &&
    Math.hypot(k.x - v.x, k.y - v.y, k.z - v.z) < 1
  );
};

/**
 * The flight to `goal` starts: from a framed view the room shapes its way, from anywhere else (behind the chair, over the bed, with the back to
 * the desk) or to a PC that looks another way it goes straight there, the short way round.
 */
const start = (s: Scope, goal: OrbitView): void => {
  const { cam } = s,
    { view } = cam;
  const yaw = view.yaw - 2 * Math.PI * Math.round((view.yaw - goal.yaw) / (2 * Math.PI));
  cam.hand = framed(s, view) && Math.abs(goal.yaw - yaw) < ABOUT ? 0 : FREE_FLIGHT;
  cam.view = { ...view, yaw };
  cam.goal = goal;
  cam.flying = true;
};

export const flyTo = (s: Scope, v: OrbitView): void => {
  cancelFlight(s);
  s.cam.atOverview = false;
  start(s, inRoom(s, heldAngles(s.held, v)));
};
/** A flight back to a view the player had, just as it was. */
export const flyBack = (s: Scope, v: OrbitView): void => {
  cancelFlight(s);
  s.cam.atOverview = false;
  start(s, v);
  s.cam.hand = FREE_FLIGHT;
};

/** The player takes the view: a flight in the air is caught where it is, and from now on the eye goes where the hand puts it. */
export const byHand = (s: Scope, by: keyof typeof FOLLOW = 'drag'): void => {
  const { cam, grip } = s;
  cancelFlight(s);
  cam.atOverview = false;
  if (cam.flying) {
    cam.flying = false;
    cam.goal = cam.view;
  }
  if (by !== 'wheel' && hover.peek()) {
    hover.value = null; // (the pointer rests on it no more: the room goes by)
  }
  cam.hand = FOLLOW[by];
  grip.stale = true;
};
/** Dev only (the shot tool): show this view at once, as it is (its angles stay until the player moves it). */
export const jump = (s: Scope, v: OrbitView): void => {
  s.cam.unclamped = false;
  s.cam.hand = 0;
  s.cam.goal = inRoom(s, v);
  s.cam.view = s.cam.goal;
};
export const flyToRoom = (s: Scope): void => {
  flyTo(s, overview(s));
  s.cam.atOverview = true;
};
export const flyToBoard = (s: Scope): void => {
  flyTo(s, boardView(s));
};
/** To the whole case of the PC in focus. */
export const flyToCase = (s: Scope): void => {
  flyTo(s, caseView(s));
};
export const flyToCpu = (s: Scope): void => {
  flyTo(s, cpuView(s));
};
/** The first graphics card's die, framed close enough that the shroud has faded (`DEVICE_LOD.gpu.fade`) and the blocks read. */
export const flyToGpu = (s: Scope): void => {
  const d = snapshot.peek()?.devices.find((x) => x.kind === 'gpu');
  const spec: { visual?: string } | undefined = d ? getSpec(d.spec) : undefined;
  const visual = spec?.visual;
  if (!d || visual === undefined || visual === '') {
    return;
  }
  const slot = Number(/\d+$/u.exec(d.slot)?.[0] ?? 0),
    b = moveRect(gpuPlan(visual).body, cardOrigin(slot, visual));
  // a long card's die is a row of SMs: frame its height, at its first third
  const h = b.h + 160,
    w = Math.min(b.w + 160, h * aspect(s));
  const v = fitRect({ x: b.x - 80, y: b.y - 80, w, h }, BOARD_Z + 300, { aspect: aspect(s), from: FLAT, margin: 0.95 });
  flyTo(s, atPc(s, v));
};
