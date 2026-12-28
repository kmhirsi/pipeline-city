// The shop's card for what the room itself takes: the second circuit, the air conditioner and the small switch. It has no stat bars: there is one of each.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { airUnit } from '@/features/site/sim/airUnits';
import { CIRCUITS, continuousW, ratedW } from '@/features/site/sim/circuits';
import { HELD_W, TARGET_MAX_C, TARGET_MIN_C } from '@/features/site/sim/climate';
import { SMALL_SWITCH } from '@/features/network/sim/rackswitch';
import { getSiteOffer, SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import { PartArt } from './PartArt';
import { OfferBlocked } from './PcOffer';

const watts = (w: number): string => `${w.toLocaleString('en-US')} W`;

const [ROOM, WALL] = CIRCUITS.map((c) => ({ amps: c.amps, all: watts(continuousW(c)), most: watts(ratedW(c)) }));

const HEAT = `All the power you use becomes heat. The building takes ${watts(HELD_W)} of it out. Over that, the room gets warmer.`;
const SHARED = 'It hangs on one of your circuits, so its watts are not there for a machine.';
const SET = `You set what it holds, from ${TARGET_MIN_C} to ${TARGET_MAX_C} °C. Colder air makes every part cooler, and costs more power.`;
const TRADE = 'There is place for one. The shop takes the old one back for 80 % of its price.';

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
    sub: 'It hangs on the back wall, its compressor outside',
    lines: [
      HEAT,
      `This moves up to ${watts(airUnit('aircon1').maxW)} of heat, and takes 1 W for each 3.7 W that it moves.`,
      SHARED,
      SET,
      TRADE,
    ],
  },
  aircon2: {
    sub: 'It hangs on the back wall, its compressor changes its speed',
    lines: [
      'At a low load it moves 8.5 W of heat for each watt: the compressor turns slowly for hours, not on and off.',
      `At its limit of ${watts(airUnit('aircon2').maxW)} it moves 4 W for each watt.`,
      'In a full room it takes about 200 W less than the split unit. That is the power of one more server.',
      'The colder you hold the room, the more it saves. If 28 °C is cool enough for your machines, the split unit does.',
      SET,
      TRADE,
    ],
  },
  [SMALL_SWITCH_OFFER.id]: {
    sub: 'On the post of the shelf with the most PCs',
    lines: [
      `${SMALL_SWITCH.copper.ports} ports of ${SMALL_SWITCH.copper.mbps / 1000} Gbit/s. One is for the cable to the router, so ${SMALL_SWITCH.copper.ports - 1} PCs fit.`,
      'With no free jack at the router it goes in the next switch. Then both share one cable.',
      'All its PCs share the speed of its one cable.',
      'Each shelf has place for one. It takes about 4 W.',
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
      <OfferBlocked id={id} />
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
