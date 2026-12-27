// One live face (chips3d.ts): the plane over a part's baked art, and the drawing of its view's layer on it.
import { Mesh, MeshBasicMaterial, PlaneGeometry, Texture } from 'three';
import type * as threeTypes from 'three';
import type { Container } from 'pixi.js';
import { DECODE_SRGB, rawSrgb } from '@/core/render/three/artlod';
import type * as artlodTypes from '@/core/render/three/artlod';
import { shareTex } from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';
import { drawLive } from './bake';

/** Whose die a face shows. */
export type ChipKind = 'die' | 'gpu' | 'npu' | 'tpm' | 'helper' | 'nic' | 'router';

/** Where a face stands: its layout rect at depth `z`, and its card's slot (a card's face only). */
export interface FaceAt {
  rect: artlodTypes.Rect;
  z: number;
  slot?: string | undefined;
}

export interface Face extends FaceAt {
  kind: ChipKind;
  parent: threeTypes.Object3D;
  mesh: Mesh;
  mat: MeshBasicMaterial;
  canvas: HTMLCanvasElement | null;
  tex: threeTypes.CanvasTexture | null;
  /** The canvas size the texture was made for, and when the face was last drawn (ms). */
  size: string;
  at: number;
}

/** Seen aslant, the baked art's own offset (`artMaterial`, up to -4 and -8 by its level) lifted it over the live layer: this one goes further. */
const faceMaterial = (): MeshBasicMaterial =>
  new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    opacity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -12,
  });

/** The drawing `tex` on a face: with it the face's shader program changes. */
function dress(mat: MeshBasicMaterial, tex: threeTypes.Texture): void {
  mat.map = tex;
  mat.defines = { ...DECODE_SRGB };
  mat.needsUpdate = true;
}

/** A mesh that draws with a face's program, so that it links before the first face shows (`world/part-kit.ts`). */
export function faceSpecimen(): Mesh {
  const mat = faceMaterial();
  dress(mat, new Texture());
  return new Mesh(new PlaneGeometry(1, 1), mat);
}

/** The face of the `kind` view under `parent`, hidden until it first draws. */
export function makeFace(parent: threeTypes.Object3D, kind: ChipKind, at: FaceAt): Face {
  const mat = faceMaterial();
  const mesh = seeThrough(new Mesh(new PlaneGeometry(1, 1), mat));
  mesh.visible = false;
  parent.add(mesh);
  const { rect, z, slot } = at;
  return {
    kind,
    parent,
    rect,
    z,
    mesh,
    mat,
    canvas: null,
    tex: null,
    size: '',
    at: -Infinity,
    ...(slot === undefined || slot === '' ? {} : { slot }),
  };
}

/** The live faces out of sight: the baked art under them shows. */
export function hideFaces(faces: readonly Face[]): void {
  for (const f of faces) {
    f.mesh.visible = false;
  }
}

export function freeFace(f: Face): void {
  f.mesh.removeFromParent();
  f.mesh.geometry.dispose();
  f.tex?.dispose();
  f.mat.dispose();
}

/** The faces in two lists: the ones that stand under one of the objects `gone` (a part taken out of a patched machine), and the rest. */
export function splitFaces(
  faces: readonly Face[],
  gone: readonly threeTypes.Object3D[],
): { kept: Face[]; taken: Face[] } {
  const out = new Set(gone),
    kept: Face[] = [],
    taken: Face[] = [];
  for (const f of faces) {
    let under = false;
    for (let o: threeTypes.Object3D | null = f.parent; o && !under; o = o.parent) {
      under = out.has(o);
    }
    (under ? taken : kept).push(f);
  }
  return { kept, taken };
}

/** Draw `view`'s part `crop` on the face at `px` pixels per unit and show it at `opacity`; false when nothing drew. */
export function paintFace(
  f: Face,
  view: Container,
  { crop, px, opacity }: { crop: artlodTypes.Rect; px: number; opacity: number },
): boolean {
  f.canvas ??= document.createElement('canvas');
  const { canvas } = f;
  const got = drawLive(view, { frame: crop, px }, canvas);
  if (!got) {
    return false;
  }
  const size = `${canvas.width}x${canvas.height}`;
  if (!f.tex || f.size !== size) {
    f.tex?.dispose();
    f.tex = shareTex(rawSrgb(canvas));
    dress(f.mat, f.tex);
    f.size = size;
  }
  // the drawing fills the canvas's top left corner (the canvas grows in steps)
  f.tex.repeat.set(got.w / canvas.width, got.h / canvas.height);
  f.tex.offset.set(0, 1 - got.h / canvas.height);
  f.tex.needsUpdate = true;
  f.mesh.position.set(crop.x + crop.w / 2, -(crop.y + crop.h / 2), f.z);
  f.mesh.scale.set(crop.w, crop.h, 1);
  f.mat.opacity = opacity;
  f.mesh.visible = true;
  return true;
}
