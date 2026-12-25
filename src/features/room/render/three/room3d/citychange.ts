// The city of another detail (the graphics settings changed, or auto-adjust lowered them): it builds beside the one in the window, in slices with a turn
// for the page between, its programs link, and then it takes the window. Built and linked in one frame it held the page for 15 s and more.
import { linked } from '@/core/render/three/compile';
import { buildCity, cityLayers, takeCity, wantedDetail } from './city';
import type { CityDetail, OutsideView, Program, RoomParts, Scene, WebGLRenderer } from './types';

/** The city under way: its view once it is built, its programs once they link. */
interface Coming {
  detail: CityDetail;
  view: OutsideView | null;
  programs: Program[] | null;
}

let coming: Coming | null = null;

/** Is another city on its way? Its slices make the frames slow: they say nothing of the GPU (`autoAdjust`). */
export const cityChanging = (): boolean => coming !== null;

/** The city on its way is not wanted any more. */
function dropComing(): void {
  coming?.view?.dispose();
  coming = null;
}

async function start(detail: CityDetail): Promise<void> {
  const own: Coming = { detail, view: null, programs: null };
  coming = own;
  const view = await buildCity(detail, () => coming === own);
  if (coming === own) {
    own.view = view;
  } else {
    view?.dispose();
  }
}

/** The one city there is now stands in this room's window. */
function stand(room: RoomParts, city: OutsideView): void {
  room.outside.mesh.removeFromParent();
  room.outside = city;
  room.cityDetail = city.detail;
  room.window.add(city.mesh);
}

/** One frame of the change: the build starts, or its programs do, or the city takes the window once they have linked. */
export function followCity(room: RoomParts, renderer: WebGLRenderer, scene: Scene): void {
  const city = cityLayers();
  if (city && city !== room.outside) {
    stand(room, city); // (it changed while this room was built or stood aside)
  }
  const want = wantedDetail();
  if (want === room.cityDetail) {
    dropComing();
    return;
  }
  if (coming?.detail !== want) {
    dropComing();
    void start(want);
    return;
  }
  const { view, programs } = coming;
  if (!view) {
    return;
  }
  // (at the hour of the one that shows: its lights stand as they will be drawn)
  const { hour, t } = room.outside.at;
  if (!programs) {
    view.setShadows(room.shadowLevel);
    view.frame(hour, t);
    coming.programs = view.startPrograms(renderer, scene);
    return;
  }
  if (!linked(programs)) {
    return;
  }
  coming = null;
  view.setShadows(room.shadowLevel);
  view.frame(hour, t);
  takeCity(view);
  stand(room, view);
}
