// What a full rack brings to the floor at the back wall: the rubber mat under it.
import { Group } from 'three';
import { softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { FLOOR_Y } from '../roomplan';
import { MAT, RACK_PLACE, along } from './plan';

/** The mat that the rack with its middle at `x` stands on, in the wall's frame (it lies before the wall). */
export function rackMat(x: number): Group {
  const g = new Group(),
    rubber = mat(0x1d_1e_22, { roughness: 0.95 }),
    west = MAT.x + x - RACK_PLACE.x;
  g.name = 'rack mat';
  g.add(softBox({ x: along(west, MAT.w), y: FLOOR_Y - MAT.h, w: MAT.w, h: MAT.h }, 200, 25_400, rubber, 60));
  return g;
}
