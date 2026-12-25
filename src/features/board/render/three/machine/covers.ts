// The cover of a rear slot on its way (machine3d.ts, `socket.ts`): it slides along the rear wall onto its opening once the card is out, and off it
// before a card goes in. It fades at the far end of its way, as a part does (`partfade.ts`).
import { PartFade } from '../partfade';
import { freeBox } from './swap';
import type { Object3D } from './types';

/** How long a cover takes (s), and how far along the wall, toward the glass, it comes from (layout units). */
const SLIDE_S = 0.25,
  SLIDE_FROM = 900;

/** One cover on its way: on to the wall, or off it (it is freed then). The fade starts at its first step, when the cover's meshes stand as they stay. */
interface Slide {
  o: Object3D;
  z: number;
  on: boolean;
  t: number;
  fade: PartFade | null;
}

/** The machine whose covers they are: only who it is. */
type Machine = object;

const slides = new WeakMap<Machine, Slide[]>();

function pose(s: Slide): void {
  const u = Math.min(1, s.t / SLIDE_S),
    k = u * u * (3 - 2 * u),
    away = s.on ? 1 - k : k;
  s.o.position.z = s.z + SLIDE_FROM * away;
  s.fade ??= new PartFade([s.o]);
  s.fade.set(Math.min(1, (1 - away) * 3));
}

/** The cover `o` starts on its way onto the wall (`on`) or off it. */
export function slideCover(m: Machine, o: Object3D, on: boolean): void {
  const all = slides.get(m) ?? [],
    was = all.find((s) => s.o === o);
  if (was) {
    was.on = on;
    was.t = Math.max(0, SLIDE_S - was.t);
    return;
  }
  slides.set(m, [...all, { o, z: o.position.z, on, t: 0, fade: null }]);
  if (on) {
    o.position.z += SLIDE_FROM;
  }
}

/** Do any covers slide now? */
export const coversSlide = (m: Machine): boolean => (slides.get(m)?.length ?? 0) > 0;

/** The covers on their way, `dt` seconds on. */
export function stepCovers(m: Machine, dt: number): void {
  const all = slides.get(m);
  if (!all || all.length === 0) {
    return;
  }
  for (const s of all) {
    s.t += dt;
    pose(s);
    if (s.t >= SLIDE_S) {
      s.fade?.end();
      if (!s.on) {
        freeBox(s.o);
      }
    }
  }
  slides.set(
    m,
    all.filter((s) => s.t < SLIDE_S),
  );
}
