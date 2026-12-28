// The hand over the room (docs/ROOM_PLACES.md "In the hand"): a PC or a rack that the player took from Parts, or lifted from its place, until he puts it down. The bar
// of the places (`features/room/ui/place`) and the room's own lit places (`world/placehand.ts`) show it; either one can put it down.
import { batch, computed, effect, signal } from '@preact/signals';
import { placePc, placeRack } from './commands';
import { snapshot } from './gameSignals';
import { selected } from './hover';
import { focusMachine, machinesView } from './machinesView';
import * as choice from './placeChoices';

/** What is in the hand; null: nothing. */
export const placeHand = signal<choice.InHand | null>(null);
/** It hangs on a pointer that is down: the release puts it there. Else the player presses a place. */
export const placeDrag = signal(false);
/** The place under the pointer, or the one that has the keyboard. */
export const placeOver = signal<choice.Choice['id'] | null>(null);
/** The wall that the eye looks at while something is in the hand. */
export const placeSide = signal<choice.Side>('desk');
/** Where the label of the place stands (client px): at the pointer of a drag, else over the place in the room. The room's view writes it; null: no label. */
export const placePoint = signal<{ x: number; y: number } | null>(null);
/** What was put down last, and where (null: in Parts): the eye goes to it. */
export const putDown = signal<{ thing: choice.Thing; place: choice.Choice['id'] | null } | null>(null);
/** The PC that has just come to a place: its cords to the room are to go in again. */
export const cordsOut = signal<number | null>(null);

const roomNow = (): choice.RoomNow => ({ machines: machinesView.value.machines, site: snapshot.value?.site });

/** What each place says to the thing in the hand. */
export const placeChoices = computed<readonly choice.Choice[]>(() => {
  const hand = placeHand.value;
  return hand ? choice.choicesFor(hand, roomNow()) : [];
});

/** The side that the eye starts at: the desk while it has a place that takes it, else the wall that does. */
function firstSide(hand: choice.InHand): choice.Side {
  const sides = choice.freeOf(choice.choicesFor(hand, roomNow())).map((c) => c.side);
  return sides.includes('desk') ? 'desk' : (sides[0] ?? 'desk');
}

/** Takes a PC or a rack in the hand. Gives why not: a machine of it runs, or there is no such thing. */
export function takeInHand(thing: choice.Thing, drag = false): string | null {
  const room = roomNow(),
    hand = choice.handOf(thing, room),
    runs = choice.runsIn(thing, room);
  if (!hand) {
    return 'it is not here any more';
  }
  if (runs) {
    return `turn ${runs.name} off first`;
  }
  batch(() => {
    selected.value = null;
    placeOver.value = null;
    putDown.value = null;
    placeSide.value = hand.from === null ? firstSide(hand) : choice.sideOf(hand.from);
    placeDrag.value = drag;
    placeHand.value = hand;
  });
  return null;
}

/** Lets go of it: it goes back to where it was. */
export function putBack(): void {
  batch(() => {
    placeHand.value = null;
    placeDrag.value = false;
    placeOver.value = null;
    placePoint.value = null;
  });
}

/** Puts it at a place, or in Parts (null). Gives why not; the thing stays in the hand then, unless it was dragged. */
export function putAt(place: choice.Choice['id'] | null): string | null {
  const hand = placeHand.peek(),
    at = placeChoices.peek().find((c) => c.id === place);
  if (!hand) {
    return null;
  }
  if (at && at.why !== null) {
    return `${at.name}: ${at.why}`;
  }
  const { thing, from } = hand;
  if (place !== from) {
    putDown.value = { thing, place };
    if ('rack' in thing) {
      placeRack(thing.rack, place);
    } else {
      placePc(thing.machine, place);
      if (place !== null) {
        focusMachine(thing.machine);
        cordsOut.value = thing.machine;
      }
    }
  }
  putBack();
  return null;
}

// (a game that ends takes it out of the hand)
effect(() => {
  if (snapshot.value === null) {
    putBack();
    cordsOut.value = null;
  }
});
// (and so does a purchase that the player takes back)
effect(() => {
  const hand = placeHand.value;
  if (hand && !choice.handOf(hand.thing, roomNow())) {
    putBack();
  }
});
