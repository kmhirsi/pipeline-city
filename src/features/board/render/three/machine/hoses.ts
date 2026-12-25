// The liquid loop's hoses (machine3d.ts): from the pump's ports to the radiator's, with a pump and a radiator both fitted.
import { PartSkin } from '@/core/render/three/materials';
import { hangSteps } from '@/core/render/three/ropesettle';
import { HOSE_COLD, HOSE_HOT, LoopHoses, hoseEnds, hoseRope } from '../cooler3d';
import type { Env } from '../cooler/types';
import { caseEnv } from './bodies';
import { relist } from './list';
import type { MachineParts } from './types';

/** What the hoses hang round: all but the two parts they join. */
const hoseEnv = (m: MachineParts): Env =>
  caseEnv(
    m,
    m.obstacles.filter((o) => o.userData['cooler'] === true || o.userData['radiator'] === true),
  );

/** The hoses of the machine as the patch will leave it, settled a few steps at a time: the patch then finds them settled (`hang`). */
export function* settleHoses(m: MachineParts): Generator<void> {
  if (!m.pump || !m.rad) {
    return;
  }
  const env = hoseEnv(m);
  for (const [a, b] of hoseEnds(m.rad.fit)) {
    yield* hangSteps(hoseRope(a, b, env));
  }
}

/**
 * The loop's hoses, only with its pump and a radiator both fitted (`hasLoop`): stiff braided hoses arcing from the pump's ports to the
 * radiator's. In the room a copy of them joins the cooler (its merges, its stand-ins, its fade), and the live ones take its place only while
 * they move (`LoopHoses.restIn`). Build my PC has only the live ones: they stay as they are (`keep`) and fade with the cooler.
 */
export function* hoses(m: MachineParts): Generator<void> {
  if (!m.pump || !m.rad) {
    return;
  }
  const h = new LoopHoses(hoseEnds(m.rad.fit), hoseEnv(m));
  m.hosePaths = h.paths();
  // (each hose's sleeve glows by its own water in the thermal view: the hot one first)
  m.hoseSkins = h.skins.map((mat, i) => [i > 0 ? HOSE_COLD : HOSE_HOT, new PartSkin([mat], 1, false)]);
  m.loop = h;
  if (m.inRoom && m.cooler) {
    const { cooler } = m;
    h.restIn(cooler, m.root);
    h.settled = (): void => m.partLod?.renew(cooler);
  } else {
    m.hoses = h;
    m.root.add(h.root);
  }
  relist(m);
  yield;
}
