// The step of the View ladder the camera is at now (`viewStep.ts` has the rule). The ladder and the Status overlay read it.
import { computed } from '@preact/signals';
import { viewInset } from '@/app/hover';
import { cameraRev } from '@/app/interaction';
import { machinesView } from '@/app/machinesView';
import { caseOf } from '@/app/pcId';
import { snapshot } from '@/app/store';
import { anchorOf, atRoom, hasTarget } from '../render/board';
import { atRack, coverOf, shareInside, stepAt } from './viewStep';

type Step = ReturnType<typeof stepAt>;

/**
 * The screen rectangle of a world object, asked once for each step of the camera, each beat and each free area: the signals below ask for the same few, and
 * each answer walks the whole room.
 */
const asked = {
  rev: -1,
  beat: snapshot.peek(),
  free: viewInset.peek(),
  at: new Map<string, ReturnType<typeof anchorOf>>(),
};
function seenAt(id: string): ReturnType<typeof anchorOf> {
  const rev = cameraRev.peek(),
    beat = snapshot.peek(),
    free = viewInset.peek();
  if (asked.rev !== rev || asked.beat !== beat || asked.free !== free) {
    Object.assign(asked, { rev, beat, free });
    asked.at.clear();
  }
  const known = asked.at.get(id);
  if (known) {
    return known;
  }
  const found = anchorOf(id);
  asked.at.set(id, found);
  return found;
}

/** The share of the free area that a world object fills; 0 when it is out of sight. */
function shareOf(id: string): number {
  const b = seenAt(id),
    { left, right, top, bottom } = viewInset.value,
    w = globalThis.innerWidth - left - right,
    h = globalThis.innerHeight - top - bottom;
  return b?.visible === true && w > 0 && h > 0 ? Math.max(b.w / w, b.h / h) : 0;
}

/**
 * The step the camera is at now: the world's room flag, then how large the board is on screen (`viewStep.ts`). Null before the 3D world answers,
 * and while the player looks at another part of the room, away from the room's own view, with the board out of sight.
 */
function stepNow(): Step | null {
  const room = atRoom(),
    share = shareOf('board');
  return room || share > 0 ? stepAt(share, room) : null;
}

/** (a computed: the camera moves every frame of a flight, and what reads it draws again only when the step changes) */
export const viewStep = computed<Step | null>(() => {
  // oxlint-disable-next-line typescript/no-unused-expressions -- read to subscribe: the step is measured again when the camera moves
  cameraRev.value;
  return stepNow();
});

/** A PC out of focus is in the picture: the player may have turned from the one in focus to the shelves behind it. */
export const othersInSight = computed<boolean>(() => {
  // (the beat too: a PC may come to stand while the view is still, as all do again after a change of the graphics)
  // oxlint-disable-next-line typescript/no-unused-expressions -- read to subscribe, as above
  [cameraRev.value, snapshot.value];
  return machinesView.value.machines.some((m) => m.kind === 'pc' && anchorOf(caseOf(m.id))?.visible === true);
});

/** The share of the free area that the part of an object in sight fills: by its longer side (`shareInside`), or its whole face (`coverOf`). */
function inSight(id: string, by: typeof shareInside): number {
  const b = seenAt(id),
    { left, right, top, bottom } = viewInset.value;
  return b?.visible === true
    ? by(b, {
        x: left,
        y: top,
        w: globalThis.innerWidth - left - right,
        h: globalThis.innerHeight - top - bottom,
      })
    : 0;
}

/** (on a phone the case and the rack under the desk are as wide as the picture: the one that shows more of itself wins) */
const rackShare = (id: string): number =>
  inSight(id, coverOf) > inSight('case', coverOf) ? inSight(id, shareInside) : 0;

/** The world ids of the racks of the game. */
const rackIds = computed(() => (snapshot.value?.site.racks ?? []).map(({ id }) => `rack.${id}`).join(' '));

/** The server racks: none stands (null), or whether the camera is at one. */
export const rackStep = computed<'here' | 'away' | null>(() => {
  // oxlint-disable-next-line typescript/no-unused-expressions -- read to subscribe, as above
  cameraRev.value;
  const standing = rackIds.value.split(' ').filter((id) => id !== '' && hasTarget(id));
  if (standing.length === 0) {
    return null;
  }
  return !atRoom() && atRack(Math.max(...standing.map((id) => rackShare(id))), shareOf('board')) ? 'here' : 'away';
});
