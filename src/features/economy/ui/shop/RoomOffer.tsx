// The shop's card for what the room itself takes: the second circuit and the air conditioner. It has no stat bars: there is one of each.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { CIRCUITS, continuousW, ratedW } from '@/features/site/sim/circuits';
import { AIR_MAX_W, HELD_W, TARGET_MAX_C, TARGET_MIN_C } from '@/features/site/sim/climate';
import { getSiteOffer } from '@/features/site/sim/siteOffers';
import { PartArt } from './PartArt';

const watts = (w: number): string => `${w.toLocaleString('en-US')} W`;

const [ROOM, WALL] = CIRCUITS.map((c) => ({ amps: c.amps, all: watts(continuousW(c)), most: watts(ratedW(c)) }));

const FACTS: Record<string, { sub: string; lines: string[] }> = {
  circuit20: {
    sub: 'An outlet for the back wall',
    lines: [
      `Its own ${WALL?.amps} A breaker: ${WALL?.all} all day, ${WALL?.most} at the most.`,
      `The outlets at the desk stay on the ${ROOM?.amps} A room circuit: ${ROOM?.all} all day.`,
      'It feeds what stands at the back wall. A server there can take one cord from each circuit.',
      'One main fuse feeds the whole flat, and the kitchen needs its part. There is nothing left for a third circuit.',
    ],
  },
  aircon1: {
    sub: 'A split unit for the back wall',
    lines: [
      `All the power you use becomes heat. The building takes ${watts(HELD_W)} of it out. Over that, the room gets warmer.`,
      `This moves up to ${watts(AIR_MAX_W)} of heat, and takes 1 W for each 3.7 W that it moves.`,
      'It hangs on one of your circuits, so its watts are not there for a machine.',
      `You set what it holds, from ${TARGET_MIN_C} to ${TARGET_MAX_C} °C. Colder air makes every part cooler, and costs more power.`,
    ],
  },
};

export function RoomOffer({ id }: { id: string }): JSX.Element | null {
  const offer = getSiteOffer(id);
  const facts = FACTS[id];
  if (offer === undefined || facts === undefined) {
    return null;
  }
  return (
    <div class="statcard" aria-label={offer.name}>
      <header class="sc-head">
        <PartArt id={id} size={96} />
        <div class="sc-title">
          <b>{offer.name}</b>
          <span class="mute">{facts.sub}</span>
        </div>
      </header>
      <ul class="sc-lines">
        {facts.lines.map((text) => (
          <li key={text}>
            <Icon name="check" size={13} /> {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
