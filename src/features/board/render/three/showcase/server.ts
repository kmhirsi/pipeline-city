/* oxlint-disable import/max-dependencies -- each part's own builder */
// A server's own parts in the showcase (showcase.ts): the models the server itself is built from (`rack/`), each alone, in the form of its tier (`rack/tiers.ts`).
import { Group } from 'three';
import type * as threeTypes from 'three';
import type { Theme } from '@/core/render/theme';
import { whole } from '@/core/render/three/steps';
import { BOARD_TIERS } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import { laid } from '../rack/boardkit';
import { caddy } from '../rack/caddy';
import { lidEtch } from '../rack/etching';
import { fanModule } from '../rack/fanwall';
import { heatsink } from '../rack/heatsink';
import { looks, settled } from '../rack/kit';
import { mainboardSteps } from '../rack/mainboard';
import { dimmRect } from '../rack/memory';
import { CHASSIS } from '../rack/plan';
import { DIMMS } from '../rack/serverplan';
import { loadPlate, packaged, socketBody } from '../rack/socket';
import { supply } from '../rack/supply';
import { dimmSlot } from '../ram3d';
import { centred, withArt } from './stand';

/** Turned by `y` (radians) about its own upright axis, and leant to the viewer by `x`. Its own place in the server counts no more (`centred` sets the outer group). */
function turned(o: threeTypes.Object3D, { x = 0, y = 0 }: { x?: number; y?: number }): Group {
  const spin = new Group(),
    lean = new Group();
  spin.rotation.y = y;
  lean.rotation.x = x;
  spin.add(o);
  lean.add(spin);
  return centred(lean);
}

/** The board of a server, bare: its sockets empty. */
export function serverBoardShowcase(tier: number): threeTypes.Object3D | null {
  const board = BOARD_TIERS[tier];
  if (board?.server !== true) {
    return null;
  }
  const g = laid(),
    L = looks();
  whole(mainboardSteps(g, L, { d: CHASSIS.short.d, visual: board.visual }));
  for (const k of [0, 1]) {
    socketBody(g, k, L);
    g.add(loadPlate(k).root);
  }
  for (const k of DIMMS.keys()) {
    const { housing, latches } = dimmSlot(dimmRect(k), false);
    g.add(housing, latches);
  }
  return turned(settled(g), { y: Math.PI });
}

/** A server's part that a PC's builder cannot make; null for any other. */
export function serverShowcase(spec: specsTypes.DeviceSpec, T: Theme): threeTypes.Object3D | null {
  const L = looks(),
    { kind, visual } = spec;
  if (kind === 'cooler') {
    const g = laid();
    g.add(heatsink(0, L, visual).root);
    return turned(g, {});
  }
  if (kind === 'fan') {
    return turned(fanModule(0, L, visual).root, {});
  }
  if (kind === 'psu') {
    // (its rear end to the viewer: the fan, the inlet, the handle)
    return turned(supply(0, L, { d: 0, visual }).root, { y: Math.PI });
  }
  if (spec.kind === 'cpu') {
    const g = laid();
    g.add(packaged(L, lidEtch(spec)));
    // (leant to the viewer: the etching says which model it is)
    return turned(g, { x: 0.75 });
  }
  // (a stick and a card: the PC's own builders make them by their `visual`)
  return kind === 'storage'
    ? centred(withArt((art) => new Group().add(caddy(0, L, { near: { art, T }, visual }).root)))
    : null;
}
