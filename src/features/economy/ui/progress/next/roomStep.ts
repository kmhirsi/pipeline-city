// The advice for a player on the way to the last goal (features/site/SITE.md "The last goal"): what lets the room do more, and cooler air when the room is hot. Pure: no DOM, no signals.

import type { Snapshot } from '@/worker/protocol';
import { HOT_ROOM_C } from '@/features/site/sim/climate';
import { airToBuy } from '@/features/site/ui/airModel';
import type { Advice, Ask } from './advice';
import { fitFix } from './fitFix';
import { partNow } from './partNext';
import { offerNow } from './stops';

const WALL = 'circuit20';
const SERVER = 'server2';

/** A hot room slows every part, and each machine takes more power for the same work. */
function cool(s: Snapshot): Advice | null {
  const { airC, airCon } = s.site.climate,
    id = airToBuy(s),
    offer = id === null ? undefined : offerNow(s, id),
    said = {
      id: 'room:cool',
      weight: 'slow',
      cost: 0.3,
      machine: null,
      head: `The room is ${Math.round(airC)} °C`,
      why: 'Every part runs hotter in it and takes more power.',
    } as const;
  if (airC < HOT_ROOM_C) {
    return null;
  }
  if (airCon?.on === false) {
    const { targetC } = airCon;
    return {
      ...said,
      fix: {
        label: 'Switch the air on',
        act: { send: [{ type: 'setAirCon', on: true }] },
        undo: [{ type: 'setAirCon', on: false, targetC }],
        done: 'The air conditioner runs',
      },
    };
  }
  return offer
    ? {
        ...said,
        fix: {
          label: 'Buy an air conditioner',
          price: offer.price,
          act: { send: [{ type: 'purchase', id: offer.id }] },
          done: 'The air conditioner runs',
        },
      }
    : null;
}

const MORE = { weight: 'more', cost: 0.4, machine: null, head: 'Your room can do more' } as const;

/** What makes the room do more: a circuit, a server or a rack that the player can have now, then cards. (A machine that is off has its own advice.) */
function moreWatts(a: Ask): Advice | null {
  const { s, view } = a,
    short = s.site.power.short?.[SERVER],
    wall = offerNow(s, WALL);
  if (wall) {
    return {
      ...MORE,
      id: `room:${WALL}`,
      why: 'A wall circuit brings power for more machines.',
      fix: {
        label: 'Buy the circuit',
        price: wall.price,
        act: { send: [{ type: 'purchase', id: WALL }] },
        done: 'The wall circuit is in',
      },
    };
  }
  if (short) {
    return {
      ...MORE,
      id: 'room:share',
      why: `The ${short.circuit.toLowerCase()} has no power left. Move some load to the other one.`,
      fix: { label: 'Open Room power', act: { go: { to: 'room' } } },
    };
  }
  const offer = offerNow(s, SERVER) ?? offerNow(s, 'rack2'),
    card = partNow(s, 'gpu');
  if (offer) {
    return {
      ...MORE,
      id: `room:${offer.id}`,
      why: offer.id === SERVER ? 'There is a place for one more server.' : 'One more rack holds more servers.',
      fix: {
        label: 'Buy it',
        price: offer.price,
        // (a rack comes into the hand; a server goes into the rack that has room)
        act: offer.id === SERVER ? { send: [{ type: 'purchase', id: SERVER }] } : { go: { to: 'whole', id: offer.id } },
      },
    };
  }
  return card
    ? { ...MORE, id: 'room:cards', why: 'A better graphics card does more jobs at once.', fix: fitFix(s, card, view) }
    : null;
}

/** At the top level: what the last goal needs now, or null (it is far, it is reached, or a steady profit is all that is missing). */
export function roomStep(a: Ask): Advice | null {
  const { s } = a,
    { full } = s.site.power;
  if (s.level.next !== null || !full) {
    return null;
  }
  const more = full.at === null && full.needs === 'more';
  return cool(s) ?? (more ? moreWatts(a) : null);
}

/** The room does all that it can: a faster processor is no step any more. */
export const isRoomFull = (s: Snapshot): boolean => (s.site.power.full?.part ?? 0) >= 1;
