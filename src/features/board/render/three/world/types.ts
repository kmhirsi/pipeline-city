// Types the world's modules take from a module they also take values from: the values come from the module, the types from here, one import each.
export type { Object3D } from 'three';
export type { Graphics } from '@/app/graphics';
export type { Box, OrbitView } from '@/core/render/three/camera';
export type { WholeOpts } from '@/core/render/three/sight';
export type { Aim, P3 } from '@/core/render/three/freelook';
export type { Pt } from '@/core/render/three/gesture';
export type { Snapshot } from '@/worker/protocol';
export type { Drag3D } from '../drag3d';
export type { HandPool } from './handpool';
export type { CaseBox } from './held';
export type { Scope, World } from './world';

/** A client point. */
export interface At {
  clientX: number;
  clientY: number;
}
