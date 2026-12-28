// Which step the page shows, for the machine in view. The lessons of `tutorial.ts` are about the first PC: while another one is in view they wait, so an empty
// PC 2 does not send the player back to "Install the processor". The second PC has its own guide (`secondPc.ts`), and so has the server rack (`rackGuide.ts`).

import { inView, machinesView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/protocol';
import * as rackGuides from './rackGuide';
import * as secondPc from './secondPc';
import { currentStep, offerNextLesson } from './tutorial';
import type { StepDef, TutorialState } from './tutorialTypes';

const FIRST = 1;

/** The lessons are of the first PC, and a player with a second one had them long ago (an old save may not say so). A replay is asked for. */
const teaches = (st: TutorialState): boolean =>
  inView.value === FIRST && (st.replay !== null || machinesView.value.machines.length < 2);

/** The step of the first PC's lessons that is up now, or null. */
export const shownStep = (s: Snapshot, st: TutorialState): StepDef | null => (teaches(st) ? currentStep(s, st) : null);

/** The next-lesson offer is about the first PC too. */
export const shownOffer = (s: Snapshot, st: TutorialState): boolean =>
  teaches(st) && currentStep(s, st) === null && offerNextLesson(s, st);

/** The second PC's guide or the rack's, once the lessons leave the place at the side free. At a server, and in trouble, the rack's comes first. */
export function shownGuide(s: Snapshot, st: TutorialState): secondPc.PcGuide | rackGuides.RackGuide | null {
  if (shownStep(s, st) !== null || shownOffer(s, st)) {
    return null;
  }
  const room = machinesView.value,
    rack = rackGuides.rackGuide(s, room, st),
    atServer = room.machines.some((m) => m.id === room.inView && m.kind === 'server');
  return rack && (rack.urgent || atServer) ? rack : (secondPc.pcGuide(s, room, st) ?? rack);
}
