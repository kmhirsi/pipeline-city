// The shop's card for one more PC: what you get, and what it is good for. It has no stat bars: a bare case has nothing to compare.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { asWord } from '@/core/ui/logicPlain';
import { BOARD_TIERS, CASE_TIERS, caseFor, getSpec } from '@/features/board/sim/specs';
import { SECOND_PC } from '../../sim/machineOffers';
import { PowerShort } from '../copy/PowerShort';
import { PartArt } from './PartArt';

const KIT = SECOND_PC.kit.map((id) => getSpec(id)?.name.split(' (')[0] ?? id).join(', ');

const LINES = [
  `${CASE_TIERS[caseFor(SECOND_PC.board)]?.name} with a ${BOARD_TIERS[SECOND_PC.board]?.name} board and two fans.`,
  `A starter kit on the shelf: ${KIT}.`,
  'You choose its place in the room: the bench, a shelf, or under the desk.',
  'It comes switched off. You build it, as you built the first one.',
  'You need a router. It says which PC gets which type of client.',
  'Clients with a PC of their own come twice as often.',
];

interface OfferCardProps {
  id: string;
  name: string;
  sub: string;
  lines: readonly string[];
}

/** Why it cannot be bought now: the tile has room for one word only. */
export function OfferBlocked({ id }: { id: string }): JSX.Element | null {
  const why = snapshot.value?.purchases.find((p) => p.id === id)?.blocked;
  return why === undefined || why === '' ? null : (
    <p class="sc-blocked">
      <Icon name="lock" size={13} /> {asWord(why)}.
    </p>
  );
}

/** The card of a whole thing (a PC, a rack, a server): its picture and what you get. */
export function OfferCard({ id, name, sub, lines }: OfferCardProps): JSX.Element {
  return (
    <div class="statcard" aria-label={name}>
      <header class="sc-head">
        <PartArt id={id} size={96} />
        <div class="sc-title">
          <b>{name}</b>
          <span class="mute">{sub}</span>
        </div>
      </header>
      <OfferBlocked id={id} />
      <PowerShort id={id} />
      <ul class="sc-lines">
        {lines.map((text) => (
          <li key={text}>
            <Icon name="check" size={13} /> {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const PcOffer = (): JSX.Element => (
  <OfferCard id={SECOND_PC.id} name={SECOND_PC.name} sub="A whole PC, for any free place" lines={LINES} />
);
