// A drive in the showcase (showcase.ts): an M.2 stick in board space, stood up; a SATA drive lies flat as it lies on its tray, its label up.
import { Group } from 'three';
import type * as threeTypes from 'three';
import type { Theme } from '@/core/render/theme';
import type * as specsTypes from '@/features/board/sim/specs';
import { driveBody, driveKindOf } from '@/features/storage/render/drives';
import { nvmeLook, nvmeStick } from '../nvme3d';
import { driveNear } from './closeup';
import { centred, marker, upright, withArt, withLayout } from './stand';

/** (the seam of a second-hand one is lit as it is made: nothing dims it here) */
const LIT = (): void => undefined;

export function driveShowcase(spec: specsTypes.StorageSpec, T: Theme): threeTypes.Object3D {
  const kind = driveKindOf(spec.visual);
  if (kind !== 'ssd-nvme') {
    // (its cover fades as the camera comes in: the inside shows)
    const label = { name: spec.name, capacityBytes: spec.capacityBytes };
    return centred(withArt((art) => driveNear({ art, T }, kind === 'hdd', label)));
  }
  return upright(
    withLayout(() =>
      withArt((art) => {
        const g = new Group();
        nvmeStick(g, driveBody(kind, 'm20'), {
          ...nvmeLook(spec),
          ...(spec.used ? { mend: LIT } : {}),
          dies: {
            art,
            T,
            reveal: (r, z, apply) => {
              art.reveal(marker(g, r, z), apply);
            },
          },
        });
        return g;
      }),
    ),
  );
}
