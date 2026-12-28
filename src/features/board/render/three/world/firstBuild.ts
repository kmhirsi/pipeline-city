/* oxlint-disable import/max-dependencies -- the first build joins the city, the room, the machine and the boot's stages */
// The boot's first build (board3d.ts, docs/render/load.md): the city in the window first, then the room and the machine beside it, a slice at a time.
import { bootStage, nextPaint, workMs } from '@/app/boot';
import { effective, isLow } from '@/app/graphics';
import type { loadBaked } from '@/core/render/three/baked';
import { setLowDetail } from '@/core/render/three/detail';
import { sliceOf } from '@/core/render/three/linkwait';
import { uploadSteps } from '@/core/render/three/uploads';
import { roomGeo } from '@/features/room/render/shell/room';
import { Room3D, prepareCity } from '@/features/room/render/three/room3d';
import { setLayoutTier } from '../../layout/layout';
import { Machine3D, machineKey } from '../machine3d';
import { current, roomAt } from './build';
import { turn } from './consts';
import { spotFor } from './places';
import { firstComes, firstStands, rebuild } from './rebuild';
import type { Core } from './world';

/** The card copies what stands now while the page builds on (`uploads.ts`). */
export async function sendShapes({ stage }: Core): Promise<void> {
  const run = uploadSteps(stage.renderer, stage.scene);
  do {
    // oxlint-disable-next-line no-await-in-loop -- a slice each turn, in sequence
    await turn();
  } while (!sliceOf(run, workMs(0)));
}

/** The first PC, built beside the room: `rebuild` takes it. */
async function firstMachine(c: Core): Promise<void> {
  const { held, live, stage } = c,
    s = current(c),
    m = await Machine3D.make(s, roomGeo(), {
      q: stage.bakes,
      chips: live.chips,
      inRoom: true,
      spot: spotFor(held, held.focus),
      slice: turn,
      budget: workMs(0),
    });
  held.made = m && { key: machineKey(s), m };
}

/**
 * The city in the window first: its programs link on the driver's threads while the room is built. The city builds a step at a time, a paint
 * between (nothing links yet); once its programs start, no paint is waited for (it would wait for them), only a turn for the page.
 */
export async function buildFirst(
  c: Core,
  baked: ReturnType<typeof loadBaked>,
  saved: Promise<Parameters<typeof firstComes>[1]>,
): Promise<void> {
  bootStage('Building the world', 0.14);
  await nextPaint();
  // (the buildings need no texture: they build in slices while the baked ones load, and the first step that paints with them waits for them)
  await prepareCity(c.stage.renderer, effective.peek().shadows, {
    between: async (label, share) => {
      bootStage(label, 0.14 + 0.14 * share);
      await nextPaint();
    },
    until: baked,
  });
  setLowDetail(isLow(effective.peek())); // (before the first machine: Low builds coarser heat pipes and labels)
  bootStage('Furnishing the room', 0.3);
  firstComes(c, await saved); // (the room and the machine are the saved game's, `app/menu/titleGame.ts`)
  await turn();
  // (the room builds a slice at a time, a turn between, no paint: the city's programs link meanwhile and a paint would wait for them)
  const first = roomAt(current(c));
  setLayoutTier(first.tier, first.caseTier);
  // (the PC with it, slice by slice in turn: it has the page while the workers shade the room's corners)
  const [room] = await Promise.all([
    Room3D.make(
      c.stage.studio,
      async (label, share) => {
        bootStage(label, 0.3 + 0.04 * share);
        await turn();
      },
      { slice: turn },
    ),
    firstMachine(c),
  ]);
  rebuild(c, true, { room, key: first.key });
  bootStage('Assembling the machine', 0.34);
  await sendShapes(c);
  rebuild(c);
  await sendShapes(c);
  firstStands(c);
}
