/* oxlint-disable import/max-dependencies -- the air conditioner in the room: its model, the game's climate, the view and the overlay's words */
// The air conditioner that the game has (`Snapshot.site.climate`) hangs on the back wall (`features/site/render/three/aircon`, SITE.md "The air conditioner in 3D").
// Its model is a chunk of its own: a game without one pays nothing.
import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import { airflowLens, viewInset } from '@/app/hover';
import { snapshot, starting } from '@/app/store';
import { COOLER } from '@/features/room/render/three/backwall/plan';
import { FRONT_Z } from '@/features/room/render/three/roomplan';
import type { SnapClimate } from '@/features/site/sim/snapTypes';
import type { AirModel } from '@/features/site/sim/airUnits';
import type { Aircon } from '@/features/site/render/three/aircon/aircon';
import { lookOf } from '@/features/site/render/three/aircon/look';
import { AirTags3D } from '../air/airtags';
import type * as heldTypes from './held';
import { fullsOf } from './rackstand';
import { reshaped } from './roomset';
import type { Core, World } from './world';

/** The unit as it hangs (`Held.aircon`). `room`: the one it was last lit in; `last`: when it last moved (s); `dev`: a dev view's climate, in place of the game's. */
export interface AirPlace {
  unit: Aircon | null;
  asked: AirModel | null;
  room: heldTypes.Held['room'];
  last: number;
  tags: AirTags3D | null;
  dev: SnapClimate | null;
}
export const newAirPlace = (): AirPlace => ({ unit: null, asked: null, room: null, last: 0, tags: null, dev: null });

/** All that shows of it, with its trunk and the part outside (world). */
const FOOT = -(COOLER.y + COOLER.h),
  ALL = new Box3(
    new Vector3(COOLER.x - 3000, FOOT - 17_500, FRONT_Z - 6000),
    new Vector3(COOLER.x + COOLER.w + 8000, FOOT + 7000, FRONT_Z + 12_000),
  ),
  SIGHT = new Frustum(),
  INTO = new Matrix4();

/** The unit of this model hangs (null: none does). */
async function hang(c: Core, model: AirModel | null): Promise<void> {
  const place = c.held.aircon;
  place.asked = model;
  const models = model ? await import('@/features/site/render/three/aircon/aircon') : null;
  if (place.asked !== model) {
    return; // (asked again meanwhile)
  }
  place.unit?.dispose();
  place.unit = models && model ? new models.Aircon(model) : null;
  if (place.unit) {
    c.stage.scene.add(place.unit.root, place.unit.room);
    place.unit.root.updateMatrixWorld(true);
  }
  if (c.held.room) {
    reshaped(c, c.held.room);
  }
}

/** The words of its inside, over the picture. */
function label({ stage, held: { aircon: a } }: World): void {
  const tags = a.unit?.tags() ?? [];
  if (tags.length === 0) {
    a.tags?.show(false);
    return;
  }
  a.tags ??= new AirTags3D();
  a.tags.set(tags);
  a.tags.show(true);
  const { left, top, width, height } = stage.canvas.getBoundingClientRect();
  a.tags.frame(stage.camera, { left, top, width, height, minTop: viewInset.peek().top });
}

/** The room's climate now; undefined: a game is on its way, and the room stands as it is until then. */
function climateNow({ dev }: AirPlace): SnapClimate | null | undefined {
  const s = snapshot.peek(),
    none = starting.peek() ? undefined : null;
  return dev ?? (s ? s.site.climate : none);
}

/** Is it in the picture? Its air in the overlay goes through the whole room. */
function seen({ stage: { camera }, held }: World): boolean {
  if (held.racks.behind) {
    return false;
  }
  SIGHT.setFromProjectionMatrix(INTO.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return airflowLens.peek() || SIGHT.intersectsBox(ALL);
}

/** The middle of the full rack that its cold air reaches first; null: none stands. */
function nearestFull({ racks }: World['held']): number | null {
  const xs = fullsOf(racks).map(({ at }) => at.x);
  return xs.length > 0 ? Math.max(...xs) : null;
}

/** A frame of it at the background's clock `t` (seconds). */
export function airconStep(w: World, t: number): void {
  const { held, stage } = w,
    a = held.aircon,
    climate = climateNow(a);
  if (climate === undefined) {
    return;
  }
  const model = climate?.airCon?.model ?? null;
  if (model !== a.asked) {
    void hang(w, model);
  }
  const { unit } = a,
    dt = Math.min(0.1, Math.max(0, t - a.last));
  a.last = t;
  if (!unit || !climate) {
    a.tags?.show(false);
    return;
  }
  unit.root.visible = !held.racks.behind;
  unit.room.visible = !held.racks.behind;
  if (!seen(w)) {
    a.tags?.show(false);
    return;
  }
  unit.set(lookOf(climate));
  const moves = unit.frame(dt);
  unit.see({ cam: stage.camera, H: stage.H, overlay: airflowLens.peek(), rackX: nearestFull(held) });
  label(w);
  if (moves) {
    stage.demand.ask();
  }
}
