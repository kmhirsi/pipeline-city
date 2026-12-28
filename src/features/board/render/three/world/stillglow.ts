// The RGB glow in each case that has not the room's pair of lights (`pclamps.ts`): one additive sheet before its far panel, brightest by the strips along the top and
// the front edge. It costs one draw a case and no light, so no lit program links again.
import { AdditiveBlending, Float32BufferAttribute, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { seeThrough } from '@/core/render/three/pick';
import { CASE_Z } from '@/features/room/render/three/roomplan';
import { CASE_IN } from '../../layout/layout';
import type { Machine3D } from '../machine3d';
import type { Held } from './held';
import { machinesOf } from './pcs';
import { atTiers } from './tiers';

/** How strong the sheet is, how fast it falls off from the strips (over the case's height and its width), and how far it is before the far panel’s plane: over its metalwork, behind the board. */
const GLOW = 0.017,
  FALL = { down: 1.3, west: 1.1 },
  BEFORE = 160;

export type Glow = Mesh<PlaneGeometry, MeshBasicMaterial>;

/** The sheet, one unit wide and high, not hung yet. */
function newGlow(): Glow {
  const plane = new PlaneGeometry(1, 1, 12, 10),
    position = plane.getAttribute('position'),
    rgb: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const v = Math.max(Math.exp((position.getY(i) - 0.5) * FALL.down), Math.exp((position.getX(i) - 0.5) * FALL.west));
    rgb.push(v, v, v);
  }
  plane.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  const look = { transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true },
    sheet = seeThrough(new Mesh(plane, new MeshBasicMaterial(look)));
  sheet.name = 'still RGB glow';
  return sheet;
}

/** The sheet goes in `m`, whose case is as the layout has it. */
function hang(sheet: Glow, m: Machine3D): void {
  const c = CASE_IN;
  sheet.scale.set(c.w, c.h, 1);
  sheet.position.set(c.x + c.w / 2, -(c.y + c.h / 2), CASE_Z + BEFORE);
  m.root.add(sheet);
}

/** The sheet in the space of a machine, the layout at its tiers: for a far PC, which has its own (`far/model.ts`). */
export function glowPlane(): Pick<Glow, 'geometry' | 'material'> {
  const { geometry, material } = newGlow(),
    c = CASE_IN;
  geometry.scale(c.w, c.h, 1);
  geometry.translate(c.x + c.w / 2, -(c.y + c.h / 2), CASE_Z + BEFORE);
  return { geometry, material };
}
/** How bright the sheet is in the case of `m` while its lights are `on` (0 to 1). */
export const glowGain = (m: Pick<Machine3D, 'caseRgb'>, on: number): number => (m.caseRgb ? GLOW * on : 0);

/** The sheet of `m`, whose case is as the layout at `at` has it: its own, one of a case that is gone, or a new one. */
function sheetOf(held: Held, m: Machine3D, at: Held['at']): Glow {
  const { glows } = held,
    own = glows.find((g) => g.parent === m.root);
  if (own) {
    return own;
  }
  const free = glows.find((g) => g.parent === null) ?? newGlow();
  if (!glows.includes(free)) {
    glows.push(free);
  }
  atTiers(at, () => {
    hang(free, m);
  });
  return free;
}

/** A sheet hangs in each case without the pair, and is as bright as the pair is in the other: they go down and come up together. */
export function glowStep(held: Held): void {
  const { glows, lamps, machine, others } = held,
    dark = others.length > 0 && lamps ? machinesOf(held).filter((m) => m !== lamps) : [];
  for (const g of glows) {
    if (!dark.some((m) => m.root === g.parent)) {
      g.removeFromParent();
    }
  }
  for (const m of dark) {
    const glow = sheetOf(held, m, m === machine ? held.at : (others.find((pc) => pc.m === m)?.at ?? null));
    glow.material.color.copy(m.accent);
    glow.material.opacity = glowGain(m, m.button?.on ?? 0) * (lamps?.lampGain ?? 0);
    glow.visible = glow.material.opacity > 0;
  }
}
