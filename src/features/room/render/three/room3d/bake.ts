// The room's light bake (`public/bake/room/`): its load, its lightmap on the meshes, and the merges that wait for it.

import { guestSets, setsOf } from '../backwall/backwall';
import { effective } from '@/app/graphics';
import { LightGrid } from '@/core/render/three/lightgrid';
import { LightmapMix, applyLightmap, loadBake, loadDirect } from '@/core/render/three/lightmapmix';
import { shareMaterials } from '@/core/render/three/sharing';
import { mergePalette } from '@/core/render/three/merge';
import { isMesh } from '@/core/render/three/nodes';
import { M } from '../outside/plan';
import { PALETTE_CELL } from './consts';
import type { Bake, Material, Object3D, RoomEnv, RoomParts, WebGLRenderer } from './types';

/** The room's light bake (`public/bake/room/`), loaded once a page: null when there is none or it cannot be read. */
const BAKE_URL = `${import.meta.env.BASE_URL}bake/room/`;
let bakeLoad: Promise<Bake | null> | null = null,
  bakeRenderer: WebGLRenderer | undefined;
/**
 * From this texture level up (High), the light maps come with the bake's exact bytes (a lossless WebP, else the PNG); below it as KTX2, a fifth of the download and a
 * quarter of the memory (a phone's). A dim texel's RGBM multiplier is a few levels of 255, and a compressed block keeps its ends to five or six
 * bits: each 4x4 block is off by up to a quarter, and the eye's lift shows the blocks on the bed by day (light.md, "Offline bakes").
 */
const EXACT_MAPS = 2;

/** The bake's files, and with a lamp cap the capped lamps' direct light (so the first probe sees it); null when they cannot be read. */
async function fetchBake(): Promise<Bake | null> {
  if (typeof createImageBitmap === 'undefined') {
    return null;
  }
  try {
    const b = await loadBake(BAKE_URL, effective.peek().textures < EXACT_MAPS ? bakeRenderer : undefined);
    if (effective.peek().lights > 0) {
      await loadDirect(BAKE_URL, b);
    }
    return b;
  } catch {
    // (no bake, or one that cannot be read: the room lights by its probe alone)
    return null;
  }
}

/** The room's light bake, its load begun on the first call. */
async function roomBake(): Promise<Bake | null> {
  bakeLoad ??= fetchBake();
  return bakeLoad;
}

/**
 * Starts loading the room's light bake now, before the room is built (its files load while the build holds the page). With the page's
 * renderer and textures under `EXACT_MAPS` the maps come as KTX2 (the formats of its GPU); a call with none, or a load begun before, takes the exact ones.
 */
export const preloadRoomBake = (renderer?: WebGLRenderer): void => {
  bakeRenderer ??= renderer;
  void roomBake();
};

/**
 * The room's merge by palette after the bake (`Room3D.mergeByPalette`): only a material that takes the room's reflections joins (`envs`), the
 * palette materials join them, and a material no mesh draws with any more leaves them. Each merged mesh keeps its hash and its place for the
 * bake's export (`partsOf`, `tools/bake/scene.ts`), so the next bake finds the same receivers and blockers.
 */
export function mergeAfterBake(root: Object3D, envs: RoomEnv, skip: readonly Object3D[]): number {
  // (the register's materials as materials of any kind: a merge asks of each material it meets)
  const mats: Set<Material> = envs.mats;
  return mergePalette(root, {
    skip,
    cell: PALETTE_CELL,
    ok: (m) => mats.has(m),
    twin: (src, c) => {
      envs.twin(src, c);
    },
    drop: (m) => {
      mats.delete(m);
    },
  });
}

/** The bake's light grid, for the materials that read it (`gridLit`); an older bake has none, and they keep the probe's light. */
function takeGrid(room: RoomParts, { manifest, grid }: Bake): void {
  if (manifest.grid && grid) {
    room.grid?.dispose();
    room.grid = new LightGrid(manifest.grid, grid, manifest.groups);
    room.grid.use();
  }
}

/** The bake's lightmap on the meshes it knows. The others keep the probe; the dev build names them (the bake is older than the room). */
export function takeBake(room: RoomParts, b: Bake): void {
  const mix = new LightmapMix(b),
    guests = guestSets(room.racks),
    was = setsOf(room.racks).map((s) => [s, s.visible] as const);
  // (the bake is of the first board in the first case: there each mesh has its hash. With another tier the desk and what stands on it
  // move, and those meshes are found by their count of corners, `loose`; a mesh with no pair keeps the probe's light)
  // (it takes only what shows: the decor that does not show now is in the bake too, and a guest is not)
  for (const [s] of was) {
    s.visible = !guests.includes(s);
  }
  applyLightmap(room.root, b, {
    map: mix.texture,
    metre: M,
    twin: (src, c) => {
      room.envs.twin(src, c);
    },
  });
  for (const [s, on] of was) {
    s.visible = on;
  }
  room.lightmap = mix;
  takeGrid(room, b);
  room.bake = b;
  room.mixKey = '';
  shareRoom(room);
}

/**
 * Equal materials as one (`shareMaterials`: fewer uniform uploads per frame), once built and again once the bake has lit its meshes. The key
 * heap and its letters change with the queue; a replaced material leaves the reflections' register.
 */
export function shareRoom(room: RoomParts): void {
  const mats: Set<Material> = room.envs.mats;
  shareMaterials(room.root, {
    skip: [room.keys],
    onReplace: (m) => {
      mats.delete(m);
    },
  });
}

/**
 * The still meshes whose materials differ only in colour, roughness and metalness as one mesh a cell of space (`mergePalette`): fewer draws
 * and fewer changes of material a frame. After the bake, as each keeps its light map's UVs (the bake's export reads the meshes it took in).
 * The racks' sets merge each on its own, as each shows and hides as one. Only materials that take the room's reflections join; the key heap and its letters
 * change with the queue, the mouse's stand-in hides when the model is in (it can come after the bake).
 */
function mergeByPalette(room: RoomParts): void {
  const sets = setsOf(room.racks),
    mats: Set<Material> = room.envs.mats,
    before = new Set(mats);
  mergeAfterBake(room.root, room.envs, [room.keys, room.mouse, ...sets]);
  for (const s of sets) {
    // (a merge takes only what shows)
    const shown = s.visible;
    s.visible = true;
    mergeAfterBake(s, room.envs, []);
    s.visible = shown;
  }
  // (a set's merge knows of its own meshes alone: a material it was done with can still draw the rest of the room)
  room.root.traverse((o) => {
    for (const m of isMesh(o) ? [o.material].flat() : []) {
      if (before.has(m)) {
        mats.add(m);
      }
    }
  });
}

/** The baked bounce once its files are in; until then, and on a mesh the bake does not know, the probe's. Then the still scenery by palette. */
export async function settleBake(room: RoomParts): Promise<void> {
  const b = await roomBake();
  if (room.gone) {
    return;
  }
  if (b) {
    takeBake(room, b);
  }
  mergeByPalette(room);
}

/** A lamp cap set after the load: the capped lamps' direct light loads now, and the next frame's mix takes it. */
export async function loadCappedDirect(room: RoomParts, bake: Bake): Promise<void> {
  try {
    await loadDirect(BAKE_URL, bake);
    room.mixKey = '';
  } catch {
    /* the lifted bounce stays */
  }
}
