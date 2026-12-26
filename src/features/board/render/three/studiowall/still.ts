// The still parts of the studio's wall (studiowall3d.ts): the wall itself, the mains plate and the router's shelf. The room's wall takes its mains plate too.
import type * as threeTypes from 'three';
import { rectBox, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tripleSocket } from '../swisssocket3d';
import { ROUTER_DEPTH, SKIRT, routerSize } from './plan';
import type * as planTypes from './plan';
import { lay, plateMaterial } from './plate';

const WALL = 0x26_2b_38,
  STEEL = 0x1c_1d_20;

/** The wall, a slab behind its face, and its skirting along the floor. */
function addSlab(root: threeTypes.Group, { face: f }: planTypes.WallPlan): void {
  const wall = mat(WALL, { roughness: 0.92 }),
    skirt = mat(0x1d_1e_22, { roughness: 0.7 });
  root.add(
    rectBox(lay(f), f.z - 600, f.z, wall),
    softBox(lay({ ...f, y1: f.y0 + SKIRT.h }), f.z, f.z + SKIRT.d, skirt, 40),
  );
}

/** The mains plate: a Swiss triple socket round its screw (three recesses, each with its three contact holes). */
export function addMains(root: threeTypes.Group, { face, mains: m }: planTypes.PlatesPlan): void {
  const steel = mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.3 }),
    black = mat(0x05_06_08, { roughness: 0.9 });
  const look = { plate: plateMaterial(), black, steel };
  tripleSocket(root, { x: m.screw[0], y: m.screw[1], z: face.z, face: m.z, look });
}

/** The shelf under the router: a board on two brackets. */
function addShelf(root: threeTypes.Group, { face, router: r }: planTypes.WallPlan): void {
  const { z } = face,
    shelf = mat(0x2a_2d_32, { roughness: 0.5 }),
    w = routerSize(4).w + 400;
  const top = lay({ x0: r.east - w + 200, x1: r.east + 200, y0: r.base - 160, y1: r.base });
  root.add(softBox(top, z, r.front + 200, shelf, 30));
  for (const bx of [r.east - w + 520, r.east - 320]) {
    const bracket = lay({ x0: bx - 80, x1: bx + 80, y0: r.base - 1100, y1: r.base - 160 });
    root.add(rectBox(bracket, z, z + ROUTER_DEPTH * 0.7, mat(STEEL, { roughness: 0.5 })));
  }
}

/** Builds the still parts into `root`. */
export function buildStill(root: threeTypes.Group, plan: planTypes.WallPlan): void {
  addSlab(root, plan);
  addMains(root, plan);
  addShelf(root, plan);
}
