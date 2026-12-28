/* oxlint-disable import/max-dependencies -- the build of a PC touches the room, the machine and what follows them */
// The PC that is not in focus comes to stand in the room (pcs.ts). The page has no parts of it: the sim is asked for its snapshot (`readMachine`), or
// has sent it, when the focus goes to a PC that does not stand yet (one just bought). Its machine is built a slice at a time beside what stands, as a
// new board is (`shellbuild.ts`), and its programs link before it is drawn.
import { booted } from '@/app/boot';
import { uploadInTurns } from '@/core/render/three/uploads';
import { roomGeo } from '@/features/room/render/shell/room';
import { Chips3D } from '../chips3d';
import { Machine3D, machineKey } from '../machine3d';
import { cheap, roomAt, uncheap } from './build';
import { leaveFar } from './far';
import { linesFollow } from './lines';
import type * as pcsTypes from './pcs';
import { spotFor } from './places';
import { Aside } from './shellaside';
import { linkBeside } from './shelllinks';
import type { Core } from './world';

type ComingPc = pcsTypes.ComingPc;
type StillPc = pcsTypes.StillPc;

/** Frees a PC that no longer stands. */
export function freePc(c: Core, { m, chips }: StillPc): void {
  leaveFar(c.held, m);
  freeMachine(c, { m, chips });
}

/** Frees what draws it alone. */
export function freeMachine(c: Core, { m, chips }: Pick<StillPc, 'm' | 'chips'>): void {
  uncheap(c, m.root);
  c.held.glows.find((g) => g.parent === m.root)?.removeFromParent(); // (it goes on in the next one)
  c.stage.scene.remove(m.root);
  chips?.dispose();
  m.dispose();
  c.stage.demand.ask();
}

/** The PC on its way is not wanted any more. */
export function dropComing(c: Core): void {
  const b = c.held.coming;
  c.held.coming = null;
  if (!b) {
    return;
  }
  const was = b.state;
  b.state = 'dropped';
  // (one that still builds is freed at its next slice)
  if (b.pc && was === 'built') {
    freePc(c, b.pc);
  }
}

/** The PC `id` for the snapshot `s`, its machine built in slices. Its pair of lights stays out: the PC in focus has the room's (`pclamps.ts`). */
async function makePc(c: Core, aside: Aside<ComingPc, pcsTypes.StillPc['s']>): Promise<void> {
  const { b, s, slices } = aside,
    { stage, held } = c,
    chips = new Chips3D();
  chips.live = c.live.chips.live;
  await aside.turn();
  const m = await Machine3D.make(s, roomGeo(), {
    q: stage.bakes,
    chips,
    inRoom: true,
    spot: spotFor(held, b.id),
    ...slices,
  });
  if (!m) {
    return;
  }
  b.pc = { id: b.id, m, s, key: machineKey(s), at: roomAt(s), chips };
  m.root.remove(m.rgb, m.spill);
  m.quiet = true;
  if (!booted.peek()) {
    m.art.dress(); // (its far model, which comes soon, needs all its art: drawn behind the loading picture, it holds no frame of the menu)
  }
  if (held.room) {
    m.setLights(held.room.liveLights);
  }
  cheap(c, m.root);
  await uploadInTurns(stage.renderer, m.root, async () => aside.turn());
  await aside.turn();
  b.state = 'links';
  aside.back();
  linesFollow(held);
  const lines = held.lines?.line.root;
  if (await linkBeside(stage, aside, { roots: lines ? [m.root, lines] : [m.root], fades: m.fades })) {
    b.state = 'built';
  }
}

async function run(c: Core, aside: Aside<ComingPc, pcsTypes.StillPc['s']>): Promise<void> {
  const { b } = aside;
  try {
    await makePc(c, aside);
  } catch (error) {
    if (!aside.off) {
      b.state = 'failed';
      // oxlint-disable-next-line eslint/no-console -- the room then stands without this PC: nothing else tells why
      console.warn('a PC was not built:', error);
    }
  }
  if (aside.off && b.pc) {
    freePc(c, b.pc);
  }
  aside.back();
  c.stage.demand.ask();
}

/** The PC `id` is built from the snapshot `s`; the build on its way goes on. */
export function startPc(c: Core, id: number, s: StillPc['s']): void {
  const { held } = c;
  if (held.coming?.id !== id) {
    dropComing(c);
    held.coming = { id, state: 'asked', pc: null, programs: [] };
  }
  const b = held.coming;
  if (b?.state === 'asked') {
    b.state = 'builds';
    void run(c, new Aside(c, b, s));
  }
}
