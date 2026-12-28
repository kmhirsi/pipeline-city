// The shop's card for a rack or a server: what you get, and what it is good for.
import type { JSX } from 'preact';
import { SHORT_CHASSIS, getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import { RACKS } from '@/worker/game/site/racks';
import { RACK_OFFERS } from '../../sim/machineOffers';
import type * as offers from '../../sim/machineOffers';
import { OfferCard } from './PcOffer';

/** The kit in words: "2 x Server PSU 500 W". */
function kitText(kit: readonly string[]): string {
  return [...new Set(kit)]
    .map((id) => {
      const n = kit.filter((x) => x === id).length,
        name = (getSpec(id) ?? getOsSpec(id))?.name.split(' (')[0] ?? id;
      return n > 1 ? `${n} x ${name}` : name;
    })
    .join(', ');
}

function linesOf({ rack, brings, kit }: offers.RackOffer): string[] {
  const { name, units, depth } = RACKS[rack];
  const out = brings.rack
    ? [
        `A ${name} of ${units} units. It takes servers up to ${depth} mm deep.`,
        'A patch panel and a switch are in it.',
        'You choose its place in the room.',
      ]
    : [];
  if (brings.chassis !== undefined) {
    out.push(
      `A server that takes 2 units: two processor sockets, two power supplies, 16 drives.`,
      brings.chassis === SHORT_CHASSIS
        ? 'It takes a network card. A graphics card is too long for it.'
        : 'It has three card slots, for graphics and AI cards too.',
      'One processor and one power supply are enough to run it.',
    );
  }
  if (kit.length > 0) {
    out.push(`On the shelf: ${kitText(kit)}.`, 'It comes switched off. You build it.');
  }
  return out;
}

/** Where it goes. */
function subOf({ rack, brings }: offers.RackOffer): string {
  if (!brings.rack) {
    return rack === 'half' ? 'For any rack' : 'For a full rack';
  }
  return rack === 'half' ? 'Under the desk, or at the foot of a shelf' : 'For the back wall';
}

export function RackOfferCard({ id }: { id: string }): JSX.Element | null {
  const offer = RACK_OFFERS.find((o) => o.id === id);
  return offer === undefined ? null : <OfferCard id={id} name={offer.name} sub={subOf(offer)} lines={linesOf(offer)} />;
}
