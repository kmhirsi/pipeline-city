// The city's geometry and lights, built in steps into the view's scene (`view.ts`).
/* oxlint-disable import/max-dependencies -- it puts each part of the city together, one module a part */
import { DirectionalLight, Group, HemisphereLight, PointLight, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { mergePalette, mergeStatic } from '@/core/render/three/merge';
import { drawsOwnMap } from '@/core/render/three/shadowreach';
import { keepAway } from './away';
import { withCanyon } from './canyon';
import { Fleet } from './cars';
import type * as carMaterialTypes from './carMaterial';
import { land } from './city';
import { CloudMap } from './cloudmap';
import { LOW_CELL, LOW_FLEET, MEDIUM_CLOUD_STRIPS, MEDIUM_FW } from './detail';
import type * as detailTypes from './detail';
import { withHaze } from './haze';
import type * as hazeTypes from './haze';
import { makeKit } from './kit';
import type * as kitTypes from './kit';
import { PAINT_K, ROAD_K, withLampLight } from './lamplight';
import type * as lamplightTypes from './lamplight';
import type * as leafTypes from './leaf';
import { lowFacadeMaterial } from './lowfacade';
import type * as lowfacadeTypes from './lowfacade';
import { GRID, parked } from './plan';
import { raiseRings } from './raise';
import type * as raiseTypes from './raise';
import { seenPlan } from './seen';
import { signWashes } from './signlight';
import type * as signlightTypes from './signlight';
import { skyDome, skyMaterial } from './sky';
import { roofSteam, steamUniforms } from './steam';
import type * as steamTypes from './steam';
import { Signals, street } from './street';
import { SHADOW_HALF } from './sunreach';
import { SHADOW_AT } from './sunway';
import type * as streetTypes from './street';
import { sweptMerge } from './sweep';
import type * as sweepTypes from './sweep';
import { STREET_REACH, facadeMaterial } from './towers/facade';
import type * as facadeTypes from './towers/facade';
import { massNow } from './towers/rings';
import type * as ringsTypes from './towers/rings';
import type { Traffic } from './traffic';
import { plantTrees } from './trees';

/** The lamps whose light is drawn (the nearest to where the window looks, down the avenue); the rest only glow. */
export const LIT_LAMPS = 8;
const LAMPS_AT = new Vector3(GRID.av0, 0, -70);

/** The next step of the build: its work, and how far along the city is (0 to 1). */
export interface Step {
  label: string;
  share: number;
}

/** The city's plan, and what the window sees of it. */
type Plan = ReturnType<typeof seenPlan>;

/** The name of the step that takes the buildings: `early` must be whole before it. */
export const RAISING = 'Raising the towers';

/** The buildings' geometry, built before the textures are in. */
export interface Massing extends Plan {
  washes: signlightTypes.SignWash[];
  rings: ringsTypes.MassRing[];
}

/** What the view has before the city: its scenes, its lights and the uniforms its materials share. */
export interface CityBase {
  scene: threeTypes.Scene;
  envScene: threeTypes.Scene;
  haze: hazeTypes.HazeUniforms;
  traffic: Traffic;
  carLight: carMaterialTypes.CarLight;
  lampLight: lamplightTypes.LampUniforms;
  sun: DirectionalLight;
  bounce: DirectionalLight;
  moon: HemisphereLight;
}

/** The built city: what the view lights, cuts, draws and frees. */
export interface City {
  kit: kitTypes.Kit;
  sweeps: sweepTypes.Sweep[];
  /** The lamps' PointLights, and Low's buildings' analytic lamp term (null at High, where the PointLights light the walls). */
  lamps: PointLight[];
  lowLamps: lowfacadeTypes.LowLamps | null;
  leaf: leafTypes.LeafUniforms;
  facade: facadeTypes.FacadeUniforms;
  steam: steamTypes.SteamUniforms;
  fleet: Fleet;
  signals: Signals;
  sky: threeTypes.ShaderMaterial;
  dome: threeTypes.Mesh;
  /** The clouds' map, which the sky reads. */
  cloud: CloudMap;
  /** The layers' objects, for `?debug` (`app/debug/city-layers.ts`). */
  parts: Record<string, threeTypes.Object3D[]>;
  /** Materials of the view's own, outside the kit. */
  disposables: threeTypes.Material[];
}

/** The sun, our tower's light thrown back, and the moon's light at night. */
export const skyLights = (): Pick<CityBase, 'sun' | 'bounce' | 'moon'> => ({
  sun: new DirectionalLight(0xff_ff_ff, 0),
  bounce: new DirectionalLight(0xff_f1_e2, 0),
  // the moon's light at night, a faint blue from the sky (it casts no glints, which a moon as a light would on every roof)
  moon: new HemisphereLight(0x5a_6f_a8, 0x1c_1e_26, 0),
});

const on = (cut: boolean): detailTypes.CityDetail => (cut ? 'low' : 'high');

/** A mesh's materials; none for another object. */
const materialsOf = (o: threeTypes.Object3D): threeTypes.Material[] =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only a drawn object has `material`, and it holds a Material or a list of them
  [(o as threeTypes.Object3D & { material?: threeTypes.Material | threeTypes.Material[] }).material ?? []].flat();

/**
 * The streets merged by material (their many small things in bearing order, cut by a sweep). With the palette cut the plain materials, which
 * differ only in colour and shine, are palette meshes; each is swept like the plain ones, or it would draw whole.
 */
function mergeStreets(
  still: Group,
  k: kitTypes.Kit,
  cuts: detailTypes.CityCuts,
): { sweeps: sweepTypes.Sweep[]; palette: threeTypes.Material[] } {
  const palette: threeTypes.Material[] = [];
  if (cuts.palette) {
    mergePalette(still);
    still.traverse((o) => {
      if (o.name === 'merged') {
        palette.push(...materialsOf(o));
      }
    });
  }
  const cell = cuts.streets ? LOW_CELL : undefined;
  const sweeps = cuts.palette
    ? [...sweptMerge(still, palette, { cell, keep: ['_pc', '_prm'] }), ...sweptMerge(still, [k.lantern], { cell })]
    : sweptMerge(still, [k.paint, k.yellow, k.iron, k.post, k.soil, k.lantern, k.trim, k.kerb], { cell });
  mergeStatic(still);
  return { sweeps, palette };
}

/** The lamps the window looks at: the buildings take them as an analytic term at Low (`lowfacade.ts`), the street takes them as PointLights. */
const windowLamps = (lights: readonly Vector3[]): Vector3[] =>
  lights.toSorted((a, b) => a.distanceTo(LAMPS_AT) - b.distanceTo(LAMPS_AT)).slice(0, LIT_LAMPS);

/** The first two steps: the streets, and the buildings' material. */
function* streetSteps(cuts: detailTypes.CityCuts, detail: detailTypes.CityDetail, { ts, seen }: Plan) {
  yield { label: 'Laying the streets', share: 0 };
  // the buildings on their facade's material, ring by ring, the trees and the land in their own (each Low cut by its flag, `detail.ts`: High has none)
  const kit = makeKit();
  const still = new Group(),
    st = street(kit, ts, { detail: on(cuts.streets), furniture: on(cuts.furniture), seen });
  still.add(st.group);
  yield { label: 'Merging the streets', share: 0.2 };
  const merged = mergeStreets(still, kit, cuts);
  const lampAt = windowLamps(st.lights);
  const lowFac = cuts.facade ? lowFacadeMaterial(lampAt) : null,
    facade = lowFac ?? facadeMaterial(detail === 'medium' ? MEDIUM_FW : 1);
  return { kit, still, signals: st.signals, ...merged, lampAt, facade, lowLamps: lowFac?.lamps ?? null };
}

/** The buildings, their signs' light, the roofs' steam and the land. */
function raiseTowers({ haze }: CityBase, { cuts, early, plan, kit, facade, detail }: TowerParts) {
  const { blocks, seen } = plan,
    washes = early?.washes ?? [],
    // (no steam with the steam cut: a plume is a draw for a few roofs)
    steam = cuts.steam ? null : roofSteam(blocks, haze);
  const raised = raiseRings(early?.rings ?? massNow(blocks, washes, { detail, seen }), facade);
  const signLight = signWashes(washes, haze, facade.u.night);
  return {
    ...raised,
    signLight,
    ground: land(kit),
    steam: steam ? [steam.mesh] : [],
    steamU: steam?.u ?? steamUniforms(),
  };
}

interface TowerParts {
  /** The buildings' detail (`towers/rings.ts`). */
  detail: detailTypes.CityDetail;
  cuts: detailTypes.CityCuts;
  early: Massing | null;
  plan: Plan;
  kit: kitTypes.Kit;
  facade: raiseTypes.Facade;
}

/** The cars, moving and parked, and the signals' lamps. */
function addTraffic(
  { scene, traffic, carLight, haze }: CityBase,
  cuts: detailTypes.CityCuts,
  { signals: lamps, seen }: { signals: readonly streetTypes.SignalLamp[]; seen: Plan['seen'] },
): { fleet: Fleet; signals: Signals } {
  const capped = cuts.fleet ? { scale: LOW_FLEET, models: 1 } : {};
  const fleet = new Fleet(traffic, parked(), { light: carLight, haze, seen, ...capped });
  const signals = new Signals(lamps);
  scene.add(fleet.group, signals.mesh);
  return { fleet, signals };
}

/** The sky round the camera, and its small copy the environment sees. */
function addSky({ scene, envScene }: CityBase, low: boolean, strips?: number): Pick<City, 'sky' | 'dome' | 'cloud'> {
  const sky = skyMaterial(low),
    dome = skyDome(sky, 15_000);
  scene.add(dome);
  envScene.add(skyDome(sky, 100));
  return { sky, dome, cloud: new CloudMap(low, strips) };
}

/** The lamps' pools on the ground, the street canyon's shade, the haze on every material in place of fog. */
function patchMaterials({ scene, lampLight, haze }: CityBase, k: kitTypes.Kit, palette: threeTypes.Material[]): void {
  withLampLight(k.asphalt, lampLight, ROAD_K);
  for (const m of [k.paving, k.kerb]) {
    withLampLight(m, lampLight);
  }
  // (the road's paint shows in the lamps' light; with the palette cut it is in the palette's meshes)
  for (const m of [k.paint, k.yellow, ...palette]) {
    withLampLight(m, lampLight, PAINT_K);
  }
  for (const m of [k.asphalt, k.paving, k.kerb, k.paint, k.yellow, ...palette]) {
    withCanyon(m);
  }
  scene.traverse((o) => {
    for (const m of materialsOf(o)) {
      withHaze(m, haze);
      keepAway(m);
    }
  });
}

/** The lights: the sun (its shadow over the near blocks), our tower's light thrown back, the lamps the window looks at. */
function addLights({ scene, sun, bounce, moon }: CityBase, lampAt: readonly Vector3[]): PointLight[] {
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 3200;
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.autoUpdate = false;
  drawsOwnMap(sun);
  sun.target.position.copy(SHADOW_AT);
  scene.add(sun, sun.target, bounce, moon);
  return lampAt.map((p) => {
    const l = new PointLight(0xff_c9_8a, 0, STREET_REACH, 2);
    l.position.copy(p);
    scene.add(l);
    return l;
  });
}

/**
 * The city, in steps. Each `yield` names the work that comes next: a caller may give the page a turn there. `early`: the buildings' geometry, if
 * it is built already.
 */
export function* citySteps(
  base: CityBase,
  { cuts, detail }: { cuts: detailTypes.CityCuts; detail: detailTypes.CityDetail },
  early: Massing | null,
): Generator<Step, City> {
  const plan = early ?? seenPlan();
  const streets = yield* streetSteps(cuts, detail, plan),
    { kit, still, sweeps, palette, facade } = streets;
  yield { label: RAISING, share: 0.4 };
  const towers = raiseTowers(base, { cuts, early, plan, kit, facade, detail });
  const { mass, casters, ground, steam, signLight } = towers;
  sweeps.push(...towers.sweeps);
  base.scene.add(still, ...mass, ...casters, ground, ...steam, signLight);
  yield { label: 'Planting the trees', share: 0.7 };
  const plants = plantTrees(plan.ts, kit, { city: on(cuts.trees), seen: plan.seen });
  sweeps.push(...plants.sweeps);
  base.scene.add(...plants.meshes, ...plants.casters);
  yield { label: 'Painting the sky', share: 0.9 };
  const traffic = addTraffic(base, cuts, { signals: streets.signals, seen: plan.seen }),
    sky = addSky(base, cuts.sky, detail === 'medium' ? MEDIUM_CLOUD_STRIPS : undefined);
  // (a ring's depth is its child, `towers/prepass.ts`)
  const own = [...mass, ...mass.flatMap((m) => m.children), ...casters, ...plants.casters, signLight, ...steam].flatMap(
    (m) => materialsOf(m),
  );
  const disposables = [...new Set(own), ...palette];
  patchMaterials(base, kit, palette);
  // (`?debug` layers: the streets with the land under them, the buildings, the trees: each hides alone)
  const parts = {
    streets: [still, ground],
    buildings: [...mass, ...casters],
    trees: [...plants.meshes, ...plants.casters],
    steam,
    signs: [signLight],
    cars: [traffic.fleet.group, traffic.signals.mesh],
    sky: [sky.dome],
  };
  const lit = { lamps: addLights(base, streets.lampAt), lowLamps: streets.lowLamps };
  const uniforms = { leaf: plants.leaf, facade: facade.u, steam: towers.steamU };
  return { kit, sweeps, ...lit, ...uniforms, ...traffic, ...sky, parts, disposables };
}
