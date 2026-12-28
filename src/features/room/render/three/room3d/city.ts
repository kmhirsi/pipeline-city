// The city in the window, one for every room: built before the room (`prepareCity`), swapped when the graphics cross the Low line.
import { PRESETS, effective, isLow } from '@/app/graphics';
import { uploadInTurns } from '@/core/render/three/uploads';
import { cityCuts, massDetail } from '../outside/detail';
import { startMassing } from '../outside/massworker';
import type { WindowRect } from '../outside/quad';
import { OutsideView } from '../outside/view';
import { WINDOW } from '../roomplan';
import { GLASS_Z } from './consts';
import type { CityDetail, Mesh, WebGLRenderer } from './types';

/** The city in the window, one for every room (a case of another tier is a new room, but the same view): it takes seconds to build. */
let city: OutsideView | null = null;
/** The city's detail now: Low graphics (`isLow`) build the cut city, textures under High's the Medium one, any other settings the full one. */
export const wantedDetail = (): CityDetail => {
  const g = effective.peek();
  if (isLow(g)) {
    return 'low';
  }
  return g.textures < PRESETS.high.textures ? 'medium' : 'high';
};
/** The window's quad for the city: its middle, its size and the depth of the glass. */
const cityQuad = (): WindowRect => [WINDOW.x + WINDOW.w / 2, -(WINDOW.y + WINDOW.h / 2), WINDOW.w, WINDOW.h, GLASS_Z];
/** A city of another detail than wanted goes (the graphics settings crossed the Low line). */
const dropOldCity = (detail: CityDetail): void => {
  if (city && city.detail !== detail) {
    city.mesh.removeFromParent();
    city.dispose();
    city = null;
  }
};
/** The city of `detail`, built now if the room has none of it. */
export const theCity = (detail: CityDetail): OutsideView => {
  dropOldCity(detail);
  return (city ??= new OutsideView(cityQuad(), { detail }));
};
/** The city for a new room: the one there is while the next one builds (`citychange.ts`), else the wanted one. */
export const roomCity = (changing: boolean): OutsideView => (changing && city ? city : theCity(wantedDetail()));

/** The city of another detail that took the page's turns to build (`citychange.ts`) is the one from now on; the old one goes. */
export function takeCity(next: OutsideView): void {
  dropOldCity(next.detail);
  city = next;
}

/** Starts building the city's buildings off the page's thread, for the `prepareCity` that comes: the boot's first call, before the renderer. */
export const startCity = (): void => {
  const detail = wantedDetail();
  startMassing(massDetail(detail, cityCuts(detail)));
};

const settled = Promise.resolve();

/** A turn for the page between two slices of the build. */
const turn = async (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

/** A city of `detail` beside the one in the window, built in slices with a turn for the page between. `on`: false once it is not wanted: it stops there. */
export const buildCity = async (detail: CityDetail, on: () => boolean): Promise<OutsideView | null> => {
  const stop = new Error('the city is not wanted'),
    pass = async (): Promise<void> => {
      await turn();
      if (!on()) {
        throw stop;
      }
    };
  try {
    return await OutsideView.make(cityQuad(), { detail, between: pass, early: { until: settled, turn: pass } });
  } catch (error) {
    if (error === stop) {
      return null;
    }
    throw error;
  }
};
/**
 * How the boot follows the city's build: `between` runs before each step, told its name and how far along the work is (0 to 1); `until`: the
 * baked textures, still loading (the buildings, which need none, build while they do).
 */
interface CityBoot {
  between?: (label: string, share: number) => Promise<void>;
  until?: Promise<void>;
}

/** A caller with no boot screen has nothing to show between the steps. */
const noWait = async (): Promise<void> => settled;

/**
 * Builds the city in the window before the room, its sun's shadow at `shadows` of the graphics settings, and starts linking its programs
 * (`compile.ts`): the driver links them while the page builds the room. The city builds a step at a time: `between` runs before each (and
 * before the programs start), told its name and how far along the work is (0 to 1), so the boot screen can say it and the page can paint.
 * Once the programs start, the caller must not wait for a paint: it would wait for the driver.
 */
export async function prepareCity(
  r: WebGLRenderer,
  shadows: number,
  { between = noWait, until }: CityBoot = {},
): Promise<void> {
  const detail = wantedDetail();
  dropOldCity(detail);
  // `until`: the baked textures, still loading: the buildings, which need none, build while they do (`OutsideView.make`)
  const held: (() => void)[] = [];
  const early = until && {
    until,
    first: (view: OutsideView) => {
      // (Low's walls have a shader of their own, a short one)
      if (!cityCuts(detail).facade) {
        held.push(view.startFirst(r, shadows));
      }
    },
    turn,
  };
  city ??= await OutsideView.make(cityQuad(), { detail, between, early });
  const c = city;
  await between('Starting the city shaders', 1);
  // (the card copies the city's shapes while the page builds the room)
  await uploadInTurns(r, c.scene, turn);

  c.setShadows(shadows);
  c.startPrograms(r);
  for (const letGo of held) {
    letGo();
  }
}

/** The city's quad in the window (its root in the room), for the debug overlay's hide. Null until `prepareCity` has built the city. */
export const cityMesh = (): Mesh | null => city?.mesh ?? null;

/** The city's view, for the debug overlay's layer toggles and its triangle count (`app/debug/city-layers.ts`). Null until the city is built. */
export const cityLayers = (): OutsideView | null => city;
