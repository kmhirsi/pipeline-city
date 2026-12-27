/* oxlint-disable import/max-dependencies -- wires the builders of the parts, each from its own file */
// The parts that show their dies from near, wired to the camera's zoom (`ArtSet.reveal`): a stick, a card, a SATA drive, each by the bands of its own builder. The
// showcase shows one alone; a server is full of them (docs/render/rack.md "From near").
import { Group } from 'three';
import type * as threeTypes from 'three';
import type { Theme } from '@/core/render/theme';
import type * as geometryTypes from '@/core/render/three/geometry';
import { whole } from '@/core/render/three/steps';
import type * as specsTypes from '@/features/board/sim/specs';
import type * as artsetTypes from '../artset3d';
import { cardModelSteps } from '../cardmodel3d';
import type * as cardtypes from '../cardtypes3d';
import { sataDriveModel } from '../drive3d';
import { dieShown, ramStick, stickFade } from '../ram3d';
import { marker, markerOn } from './stand';

/** Who bakes the art of the dies, and the palette. */
export interface NearHost {
  art: artsetTypes.ArtSet;
  T: Theme;
}

/** A stick over `r`: its spreader goes and its chips' dies come in as the camera comes to a chip. Each chip's face reads its own zoom, the cover goes with the nearest. */
export function stickNear(
  { art, T }: NearHost,
  spec: specsTypes.RamSpec,
  r: geometryTypes.RectLike,
): threeTypes.Object3D {
  const st = ramStick(spec.visual, r, { ecc: Boolean(spec.ecc), label: spec.name, dies: { art, T, spec } }),
    seen = st.dies.map(() => 0);
  for (const [i, at] of st.dies.entries()) {
    art.reveal(at, (zoom) => {
      seen[i] = dieShown(zoom);
      stickFade(st, Math.max(...seen));
    });
  }
  return st.root;
}

/** A card, standing, built in steps: its cooler fades and its face shows as the camera comes in, then the lid of each of its dies. */
export function* cardNearSteps({ art, T }: NearHost, slot: cardtypes.CardSlot): Generator<void, cardtypes.Card3D> {
  const card = yield* cardModelSteps({ art, T }, slot);
  card.pose(0);
  art.reveal(markerOn(card.root, card.face), card.pose);
  // (a NIC's controller: its lid fades over the die's own band, as in the case)
  if (card.die) {
    art.reveal(markerOn(card.root, card.die.stand), card.lod);
  }
  // (a graphics or an AI card's two dies: each lid fades over its own die's band)
  for (const d of card.dies) {
    art.reveal(markerOn(card.root, d.stand), d.lod);
  }
  return card;
}

/** `cardNearSteps`, all at once. */
export const cardNear = (at: NearHost, slot: cardtypes.CardSlot): cardtypes.Card3D => whole(cardNearSteps(at, slot));

/** A SATA drive: its cover fades and its inside shows (`driveinner3d.ts`). A marker at each place of the drive's own frame carries the zoom. */
export function driveNear({ art, T }: NearHost, hdd: boolean, label: Parameters<typeof sataDriveModel>[1]): Group {
  const root = new Group(),
    drive = sataDriveModel(hdd, label, {
      art,
      T,
      reveal: ([x, y, z], apply) => {
        art.reveal(marker(root, { x, y: -y, w: 0, h: 0 }, z), apply);
      },
    });
  root.add(drive.root);
  return root;
}
