// The walk by the keys (board3d.ts): the arrows walk the eye through the room. While the right mouse button looks round, W A S D walk too and Q E go
// down and up, as in a game; the letters are the overlays' keys else (`keys.ts`). Shift runs. The room's walls stop the eye, the furniture does not.
import { eyeOf } from '@/core/render/three/camera';
import { moveBy } from '@/core/render/three/freelook';
import { seenFrom } from '@/core/render/three/stand';
import { CASE_FRONT } from '@/features/room/render/three/roomplan';
import { nearest } from './beside';
import { byHand } from './flights';
import { rackHeightSeen } from './rackids';
import { handRoom } from './rackview';
import type { Box, OrbitView } from './types';
import type { Scope, Walk } from './world';

/** The walk (world units a second; 18,700 a metre), and how much faster the eye runs. */
const PACE = 30_000,
  RUN = 2.2;
/** By the machine the eye goes slower: this many times a second the height it shows at the case, down to `PACE_LEAST`. */
const CLOSE = 2.5,
  PACE_LEAST = 1500;
/** The longest step (s): a frame that took long makes no leap. */
const STEP_MOST = 0.1;

/** What each key asks for, by its place on the keyboard (`KeyboardEvent.code`: the same keys on every layout). */
type Way = Partial<Record<'ahead' | 'side' | 'up', 1 | -1>>;
const ARROWS: Record<string, Way> = {
  ArrowUp: { ahead: 1 },
  ArrowDown: { ahead: -1 },
  ArrowLeft: { side: -1 },
  ArrowRight: { side: 1 },
};
const LETTERS: Record<string, Way> = {
  KeyW: { ahead: 1 },
  KeyS: { ahead: -1 },
  KeyA: { side: -1 },
  KeyD: { side: 1 },
  KeyQ: { up: -1 },
  KeyE: { up: 1 },
};

/** What the keys that are down ask for together (two that oppose each other: nothing). */
export function wayOf(keys: ReadonlySet<string>, run: boolean): Walk {
  const w: Walk = { ahead: 0, side: 0, up: 0, run };
  for (const k of keys) {
    const { ahead = 0, side = 0, up = 0 } = ARROWS[k] ?? LETTERS[k] ?? {};
    w.ahead += ahead;
    w.side += side;
    w.up += up;
  }
  return {
    ahead: Math.sign(w.ahead),
    side: Math.sign(w.side),
    up: Math.sign(w.up),
    run,
  };
}

/** How far `a` lies out of the span. */
const off = (a: number, lo: number, hi: number): number => Math.max(0, lo - a, a - hi);

/** How fast the eye walks from this view. */
export function paceOf(v: OrbitView, { x, y, w, h }: Box): number {
  const e = eyeOf(v),
    away = Math.hypot(off(e.x, x, x + w), off(-e.y, y, y + h), off(e.z, 0, CASE_FRONT));
  return Math.max(PACE_LEAST, Math.min(PACE, away * 2 * Math.tan((v.fov * Math.PI) / 360) * CLOSE));
}

/** One frame of the walk: level along the way the eye looks (it does not sink as it looks down), and up and down. */
export function walkStep(s: Scope, dt: number): void {
  const { cam, grip } = s,
    { ahead, side, up, run } = grip.walk,
    goes = Math.hypot(ahead, side, up);
  if (goes === 0 || cam.menu) {
    grip.walked = false;
    return;
  }
  if (!grip.walked) {
    grip.walked = true;
    byHand(s, 'walk');
  }
  const v = cam.goal,
    pace = Math.min(
      nearest(s.held, (spot, box) => paceOf(seenFrom(v, spot), box)),
      Math.max(PACE_LEAST, rackHeightSeen(s.held, v) * CLOSE),
    ),
    k = (pace * (run ? RUN : 1) * Math.min(STEP_MOST, dt)) / goes,
    sy = Math.sin(v.yaw),
    cy = Math.cos(v.yaw);
  cam.goal = moveBy(v, { x: (cy * side - sy * ahead) * k, y: up * k, z: (-sy * side - cy * ahead) * k }, handRoom(s));
  // (a turn begun round a part goes on as a look round: the eye has left the place it walked round from)
  grip.round = null;
}

/** What takes the arrows for itself while it has the focus. */
const TAKES =
  'input, textarea, select, [contenteditable="true"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [role="slider"]';

/** Does something of the page take the keys: a text field, a menu, a window over the room? */
const taken = (e: KeyboardEvent): boolean =>
  e.ctrlKey ||
  e.metaKey ||
  e.altKey ||
  (e.target instanceof Element && e.target.closest(TAKES) !== null) ||
  document.querySelector('[aria-modal="true"], .modal-back, .held, .pl-menu') !== null;

/** The walk's keys, on the window: they come before the overlays' (`capture`), which share letters with them. */
export function listenWalk(s: Scope): void {
  const down = new Set<string>();
  let looking = false;
  const read = (run: boolean): void => {
    s.grip.walk = wayOf(down, run);
  };
  const drop = (keys: Iterable<string>): void => {
    for (const k of keys) {
      down.delete(k);
    }
  };
  s.stage.canvas.addEventListener('pointerdown', (e) => {
    looking ||= e.button === 2;
  });
  globalThis.addEventListener('pointerup', (e: PointerEvent) => {
    if (e.button === 2) {
      looking = false;
      drop(Object.keys(LETTERS));
      read(e.shiftKey);
    }
  });
  globalThis.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        read(true);
      }
      const letter = looking && e.code in LETTERS;
      if (s.cam.menu || !(letter || e.code in ARROWS) || taken(e)) {
        return;
      }
      e.preventDefault();
      if (letter) {
        e.stopPropagation();
      }
      down.add(e.code);
      read(e.shiftKey);
    },
    true,
  );
  globalThis.addEventListener('keyup', (e: KeyboardEvent) => {
    down.delete(e.code);
    read(e.shiftKey);
  });
  globalThis.addEventListener('blur', () => {
    looking = false;
    down.clear();
    read(false);
  });
}
