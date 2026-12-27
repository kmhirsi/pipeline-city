/* oxlint-disable import/max-dependencies -- each part's own builder */
// The parts with dies in the showcase (showcase.ts): memory, the cards, the CPU and the TPM. Their covers fade as the camera comes in.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import type { Theme } from '@/core/render/theme';
import type * as specsTypes from '@/features/board/sim/specs';
import { GEO } from '../../layout/layout';
import { cpuModel } from '../cpu3d';
import { mendCard } from '../mend3d';
import { helperModel, helperOpen, helperStillFade, helperStills } from '../helper3d';
import { tpmDieFace, tpmDieFade, tpmModel } from '../tpm3d';
import { cardNear, stickNear } from './closeup';
import { marker, upright, withArt, withLayout } from './stand';

export function ramShowcase(spec: specsTypes.RamSpec, T: Theme): threeTypes.Object3D {
  return upright(
    withLayout(() => withArt((art) => stickNear({ art, T }, spec, must(GEO.dimm[0], 'memory slot').rect))),
    true,
  );
}

export function cardShowcase(spec: specsTypes.CardSpec | specsTypes.NicSpec, T: Theme): threeTypes.Object3D {
  // (standing, as in the case, and it stays so: its cooler fades and its face shows as the camera comes in)
  const card = withLayout(() =>
      withArt((art) => {
        const slot = { kind: spec.kind, visual: spec.visual, slot: 0 },
          built = cardNear({ art, T }, slot);
        if (spec.used) {
          mendCard(built, slot);
        }
        return built.root;
      }),
    ),
    stood = upright(card);
  // (a graphics or an AI card shows its cooler; a NIC's parts stand on its north face, away from the viewer: half a turn shows them first)
  if (spec.kind === 'nic') {
    stood.rotation.y = Math.PI;
  } else {
    // (its tile shows it closed: open, only the bare board was left)
    delete card.userData['open'];
  }
  return stood;
}

export function cpuShowcase(spec: specsTypes.CpuSpec, T: Theme): threeTypes.Object3D {
  return upright(
    withLayout(() =>
      withArt((art) => {
        const c = cpuModel(art, T, spec);
        art.reveal(c.centre, c.lod);
        return c.root;
      }),
    ),
  );
}

/** The die's still fades in as the camera comes in, as the game's live die does. */
export function tpmShowcase(visual: string, T: Theme): threeTypes.Object3D {
  return upright(
    withLayout(() =>
      withArt((art) => {
        const g = new Group();
        tpmModel(g, visual, (top, r, z) => {
          if (r.part !== 'die') {
            return;
          }
          const face = tpmDieFace({ art, T, visual }, top, { r, z: z + 2 });
          art.reveal(marker(top, r, z + 2), (zoom) => {
            tpmDieFade(face, zoom, r.w);
          });
        });
        return g;
      }),
    ),
  );
}

/** The helper slot's module, on the first board that has the slot: the dies' stills fade in and the coprocessor's lid goes, as in the case. */
export function helperShowcase(visual: string, T: Theme): threeTypes.Object3D {
  return upright(
    withLayout(
      () =>
        withArt((art) => {
          const g = new Group(),
            r = must(GEO.helper, 'helper slot'),
            m = helperModel(g, visual, r),
            stills = helperStills({ art, T }, g, m);
          art.reveal(marker(g, r, m.face.z), (zoom) => {
            helperOpen(m, zoom);
            helperStillFade(stills, m, zoom);
          });
          return g;
        }),
      1,
    ),
  );
}
