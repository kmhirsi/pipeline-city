// The one set of materials that every cable wears, of the PC and of the room (docs/render/board.md "3D cables"): a cable differs from
// another by its colour and its weave, never by a finish of its own.
import type * as threeTypes from 'three';
import { mat } from './materials';

type Mat = threeTypes.MeshStandardMaterial;

/** How rough a cable's skins are: the PVC of a cord and of the boot moulded on it, a woven sleeve, a nylon plug, its coloured collar or clip. */
const PVC = 0.55,
  BRAID = 0.62,
  NYLON_PLUG = 0.5,
  COLLAR = 0.45;

/** The dark nylon of a plug in the case, and the black of a connector's insides. */
const HOUSING = 0x1d_1e_22,
  INSIDE = 0x05_06_08;

/** Smooth PVC: a cord's jacket, and the boot, the plug or the strain relief moulded on it. */
export const pvcMat = (tone: number): Mat => mat(tone, { roughness: PVC });

/** A woven sleeve: its weave `tex` is its colour and its relief. */
export const braidMat = (tex: threeTypes.Texture | null): Mat =>
  mat(0xff_ff_ff, { map: tex, bumpMap: tex, bumpScale: 0.6, roughness: BRAID });

/** A plug's nylon body (dark, or the colour of its lead). */
export const housingMat = (tone = HOUSING): Mat => mat(tone, { roughness: NYLON_PLUG });

/** The collar or the clip that shows a lead's colour on its plug. */
export const collarMat = (tone: number): Mat => mat(tone, { roughness: COLLAR });

/** A bright metal part of a plug: a shell, a pin, a latch. */
export const nickelMat = (): Mat => mat(0xb9_ba_bf, { metalness: 0.9, roughness: 0.26 });

/** A gold contact. */
export const goldMat = (): Mat => mat(0xd4_af_5f, { metalness: 0.9, roughness: 0.3 });

/** The black insulator inside a connector. */
export const insulatorMat = (): Mat => mat(INSIDE, { roughness: 0.7 });
