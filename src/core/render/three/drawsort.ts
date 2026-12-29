// The opaque draws of a frame in program order (docs/render/case.md "Build my PC's frame"). three sorts them by material id, so the
// programs come mixed: each change of program uploads the lights and the camera again. `byProgram` puts the draws of one program in a row,
// then by material, then front to back. The depth buffer makes the picture the same in any order.
// Use: `renderer.setOpaqueSort(byProgram)`, and `rankMaterials` after a frame that drew new materials.
import type { Material, Object3D } from 'three';
import { lowDetail } from './detail';
import { drawFlat } from './flatdraw';
import { keepWorldStill } from './stillworld';

interface Ranked {
  _rank?: number;
}

/** One draw of three's render list (the fields the sort reads). */
export interface DrawItem {
  id: number;
  groupOrder: number;
  renderOrder: number;
  z: number;
  material: Material;
}

const rankOf = (m: Material & Ranked): number => m._rank ?? 0;

const setRank = (m: Material & Ranked, rank: number): void => {
  m._rank = rank;
};

/** Meshes, lines, points and sprites carry a material. */
const hasMaterial = (o: Object3D): o is Object3D & { material: Material | Material[] } => 'material' in o;

/** three's own opaque order, with the material's program rank before its id. A material with no rank yet sorts first. */
export function byProgram(a: DrawItem, b: DrawItem): number {
  if (a.groupOrder !== b.groupOrder) {
    return a.groupOrder - b.groupOrder;
  }
  if (a.renderOrder !== b.renderOrder) {
    return a.renderOrder - b.renderOrder;
  }
  const ma = a.material,
    mb = b.material;
  if (ma !== mb) {
    const d = rankOf(ma) - rankOf(mb);
    if (d !== 0) {
      return d;
    }
    if (ma.id !== mb.id) {
      return ma.id - mb.id;
    }
  }
  if (a.z !== b.z) {
    return a.z - b.z;
  }
  return a.id - b.id;
}

/** The id of the program three linked for a material (its renderer properties' `currentProgram`), 0 before it has one. */
export function programId(props: unknown): number {
  if (typeof props !== 'object' || props === null || !('currentProgram' in props)) {
    return 0;
  }
  const p = props.currentProgram;
  return typeof p === 'object' && p !== null && 'id' in p && typeof p.id === 'number' ? p.id : 0;
}

/** How many drawn frames pass between two rankings of a scene that did not say it changed. */
const RANK_EVERY = 32;

/** The ranks of a scene's materials, kept up to date frame by frame (the 3D world and Build my PC's stage). */
export class ProgramRanks {
  private frames = 0;
  private low = false;
  private readonly programOf: (m: Material) => number;

  constructor(renderer: { properties: { get: (m: Material) => unknown } }) {
    this.programOf = (m) => programId(renderer.properties.get(m));
  }

  /**
   * After a drawn frame of `root`: ranks its materials on the first, then each `RANK_EVERY` frames (a new material or program waits that long at
   * most), and at once when the tier changes. At Low every rank is 0, which is three's own order: Low's case shade (`caseshade.ts`) gives the
   * lit materials a program of their own, and the machine has faces at one depth (a header's pins on its floor) whose order is the picture.
   * `changed`: the frame drew a change (`DrawGate.forced`: a view drawn on demand may have new materials or programs), so it ranks now.
   */
  drew(root: Object3D, changed = false): void {
    const low = lowDetail();
    if (this.frames++ % RANK_EVERY === 0 || low !== this.low || changed) {
      this.low = low;
      rankMaterials(root, low ? () => 0 : this.programOf);
    }
  }
}

/** The parts of three's renderer that `stillFrames` uses. */
interface SortingRenderer {
  properties: { get: (m: Material) => unknown };
  setOpaqueSort: (sort: (a: DrawItem, b: DrawItem) => number) => void;
}

/**
 * Sets a scene that mostly stands still up for a cheap frame on the CPU (docs/render/three.md "The scene pass on the CPU"): its matrices
 * stay between moves (`keepWorldStill`), one walk of its tree does for all (`drawFlat`) and its opaque draws go in program order.
 * Returns the ranks: call `drew` after each drawn frame.
 */
export function stillFrames(renderer: SortingRenderer, scene: Object3D): ProgramRanks {
  keepWorldStill(scene);
  drawFlat(scene);
  renderer.setOpaqueSort(byProgram);
  return new ProgramRanks(renderer);
}

/** Give each material under `root` its program's number (`programOf`: 0 when it has none yet) as its rank for `byProgram`. */
export function rankMaterials(root: Object3D, programOf: (m: Material) => number): void {
  root.traverse((o) => {
    if (!hasMaterial(o)) {
      return;
    }
    for (const m of [o.material].flat()) {
      setRank(m, programOf(m));
    }
  });
}
