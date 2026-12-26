// The programs of parts that do not stand in the machine yet. A part that joins it, or a see-through one on its way (`PartFade`), may draw with a
// program that the first picture had not: it linked while the game played, and a new lit program holds the page for 80 to 300 ms, however long the
// draw waits for it (docs/render/load.md). A few parts have all the looks of the catalog (`kit-parts.ts`). Each is built once here, off the scene, as a
// patch builds it (`machine/merged-part.ts`), and leaves a specimen of each of its looks. Their programs link with the first picture's, and again with
// each picture whose lights differ. Nothing here is drawn or freed: three drops a program with its last material.
import type { Program } from '@/core/render/three/compile';
import { lowDetail } from '@/core/render/three/detail';
import { specimens } from '@/core/render/three/specimen';
import { faceSpecimen } from '../chipface3d';
import { partContext } from '../machine/list';
import { mergedPart } from '../machine/merged-part';
import { radiatorIn } from '../machine/start';
import type { Machine3D } from '../machine3d';
import { kitFor } from './kit-parts';
import { linkAhead } from './links';

type Looks = ReturnType<typeof specimens>;

/** The specimens of the parts built so far, by the part and the detail it was built with. */
const made = new Map<string, Looks>();
/** The specimen of a die's live face. */
let face: ReturnType<typeof faceSpecimen> | null = null;

/** The specimens of the part `d`: built on the first call. */
function* looksOf(m: Machine3D, d: ReturnType<typeof kitFor>[number], rad: Machine3D['rad']): Generator<void, Looks> {
  const key = `${d.spec}|${lowDetail()}`,
    had = made.get(key);
  if (had) {
    return had;
  }
  const { holder } = yield* mergedPart(d, { ...partContext(m), rad }, m.root.matrixWorld),
    looks = specimens(holder);
  made.set(key, looks);
  return looks;
}

/** Starts the programs of the kit, a slice at a time, for the machine `m` on this stage; each part's programs go to `add`. */
export function* kitSteps(
  stage: Parameters<typeof linkAhead>[0],
  m: Machine3D,
  add: (programs: readonly Program[]) => void,
): Generator<void> {
  const devs = kitFor([...m.rects.keys()]),
    rad = m.rad ?? radiatorIn(devs);
  for (const d of devs) {
    add(yield* linkAhead(stage, yield* looksOf(m, d, rad)));
  }
  // (a die's live face draws first when the eye comes near its chip)
  face ??= faceSpecimen();
  add(yield* linkAhead(stage, [face]));
}
