// `bake.mjs --racks`: the atlas of the last bake with the room as it is now, for a change of what comes with the server racks alone. Each receiver that the last bake
// knows keeps its texels; the new ones go in the free ones, and in a few new rows at the atlas's top.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { decode, readWork } from './work.mjs';

/** @import { Atlas } from './atlas' */
/** @import { BakeScene } from './blender' */
/** @import { BakeManifest } from '@/core/render/three/lightmapmix' */

/** The most texels of all the maps on a small GPU (light.md, "Size and budget"), and how many whole maps they are (nine, and four of half the size: `ktx2.mjs`). */
const MOST = 16e6,
  MAPS = 10,
  /** A chart with no free place is pressed to this many rows: the second back wall of 136 fits again where it was. */
  LOW = 52;

/**
 * A mesh of the last bake's `scene.json`, as far as it is read here.
 * @typedef {{ receiver: boolean; corners: number; uv: number; chart: number; state?: string }} OldMesh
 */

/**
 * @param {unknown} v
 * @returns {v is OldMesh[]}
 */
const areMeshes = (v) =>
  Array.isArray(v) &&
  v.every(
    (/** @type {unknown} */ m) => typeof m === 'object' && m !== null && 'receiver' in m && 'uv' in m && 'chart' in m,
  );

/**
 * The last bake's receivers by their hash: their UVs, their charts and their state.
 * @param {string} work
 * @param {BakeManifest} manifest
 */
function lastReceivers(work, manifest) {
  const { meshes } = readWork(path.join(work, 'scene.json')),
    bin = readFileSync(path.join(work, 'scene.bin')),
    old = areMeshes(meshes) ? meshes.filter((m) => m.receiver) : [];
  if (old.length !== manifest.meshes.length) {
    throw new Error("the work dir is not the last bake's");
  }
  /** @param {number} off @param {number} n */
  const part = (off, n) => bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + 4 * n);
  return new Map(
    old.map((m, k) => {
      const e = manifest.meshes[k];
      return [
        e?.hash ?? '',
        {
          name: e?.name ?? '',
          state: m.state,
          uv: new Float32Array(part(m.uv, 2 * m.corners)),
          chart: new Uint32Array(part(m.chart, m.corners)),
        },
      ];
    }),
  );
}

/**
 * The receivers' atlas for `--racks`. It throws when anything but the racks' own things changed: that needs a full bake.
 * @param {BakeScene['meshes']} receivers
 * @param {BakeManifest} manifest
 * @param {{ work: string; texels: number; padding: number; atlas: typeof import('./atlas'); fit: typeof import('./fit') }} by
 * @returns {Promise<Atlas>}
 */
export async function racksAtlas(receivers, manifest, { work, texels, padding, atlas, fit }) {
  const old = lastReceivers(work, manifest),
    hashes = new Set(receivers.map((m) => m.hash)),
    fresh = receivers.filter((m) => !old.has(m.hash)),
    gone = [...old].filter(([hash]) => !hashes.has(hash)).map(([, m]) => m),
    others = [...fresh, ...gone].filter((m) => m.state !== 'racks').map((m) => m.name);
  if (others.length > 0) {
    throw new Error(`--racks: the room changed too, bake it all: ${others.join(', ')}`);
  }
  console.log(`racks: ${fresh.length} new receivers (${fresh.map((m) => m.name).join(', ')}), ${gone.length} gone`);
  const { width, height } = manifest,
    kept = receivers.flatMap((m) => old.get(m.hash) ?? []),
    corners = new Uint16Array(kept.flatMap((m) => [...m.uv].map((v) => Math.round(v * 65_535)))),
    top = atlas.chartTexels(corners, { width, height, grow: padding }),
    used = new Uint8Array(width * height);
  // (its rows count from the top, the fit's from the bottom)
  for (let y = 0; y < height; y++) {
    used.set(top.subarray(y * width, (y + 1) * width), (height - 1 - y) * width);
  }
  const small =
      fresh.length === 0
        ? { width: 1, height: 1, meshes: [], utilization: 0 }
        : await atlas.buildAtlas(
            fresh.map((m) => ({
              pos: decode(m.pos, Float32Array) ?? new Float32Array(),
              index: decode(m.index, Uint32Array),
            })),
            texels,
            padding,
          ),
    // (an even height: some maps have half the size)
    rows = Math.max(0, 2 * Math.floor((MOST - 1) / MAPS / width / 2) - height),
    first = 1 + Math.max(0, ...kept.map((m) => new Uint32Array(m.chart).toSorted().at(-1) ?? 0)),
    placed = fit.fitIn({ width, height, used }, small, { rows, low: LOW, padding, first });
  return {
    ...placed,
    meshes: receivers.map((m) => {
      const was = old.get(m.hash),
        now = placed.meshes[fresh.indexOf(m)];
      if (was) {
        return { chart: was.chart, uv: was.uv.map((v, i) => (i % 2 === 0 ? v : (v * height) / placed.height)) };
      }
      if (!now) {
        throw new Error(`no texels for ${m.name}`);
      }
      return now;
    }),
  };
}
