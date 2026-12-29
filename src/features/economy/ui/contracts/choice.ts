// What the page asks when a drive must be chosen: for an offer, and for a contract that moves. Pure but for the command of its button.
import { acceptContract, moveContract } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import { fmtLeft } from '@/features/jobs/ui/window/names';
import type { ContractOfferSnap, ContractSnap, ContractsSnap } from '@/worker/game/types';
import { driveRows } from './drives';
import type * as drives from './drives';
import * as facts from './facts';

export interface Choice {
  key: string;
  title: string;
  sub: string;
  facts: readonly facts.Fact[];
  rows: readonly drives.DriveRow[];
  /** What happens with the drive that is chosen, in two lines. */
  after: (to: drives.DriveRow) => string[];
  /** The word of the button, and what it does. */
  verb: string;
  run: (to: drives.DriveRow) => void;
}

type Drives = ContractsSnap['drives'];

const forOffer = (o: ContractOfferSnap, all: Drives): Choice => ({
  key: `offer ${o.id}`,
  title: 'Where does it go?',
  sub: `${o.name} for ${o.client}: ${facts.kib(o.bytes)} for ${fmtLeft(o.duration)}`,
  facts: [
    facts.targetOf(o),
    { ...facts.marginOf(o, 0), tone: 'plain' },
    { ...facts.missOf(o), sub: `If it ends ${fmtMoney(o.breach)}, if the data is lost ${fmtMoney(o.penalty)}` },
  ],
  rows: driveRows(all ?? [], o),
  after: (to) => [
    `Goes to ${to.name}. It pays ${fmtMoney(o.rate * o.duration)} for the whole time.`,
    'You can move it later. A move has no fee.',
  ],
  verb: 'Accept on',
  run: (to) => {
    acceptContract(o.id, to);
  },
});

function forMove(c: ContractSnap, all: Drives): Choice {
  const from = { machine: c.machine ?? 1, deviceId: c.deviceId },
    on = all?.find((d) => d.machine === from.machine)?.on ?? 'The PC';
  return {
    key: `move ${c.id}`,
    title: 'Move the data',
    sub: `${c.name} for ${c.client}: ${facts.kib(c.bytes)}, now on ${on}, ${c.drive}`,
    facts: [facts.targetOf(c), facts.marginOf(c, c.missed), facts.missOf(c)],
    rows: driveRows(all ?? [], c, from),
    after: (to) => [
      to.machine === from.machine
        ? 'The copy goes from drive to drive.'
        : 'The copy goes over the network. Client downloads are slower while it runs.',
      `${on} serves the client until the copy is done. The pay goes on.`,
    ],
    verb: 'Move to',
    run: (to) => {
      moveContract(c.id, to);
    },
  };
}

/** Null: nothing is to choose, or what it was for is gone. */
export function choiceOf(s: ContractsSnap, what: { offer: number } | { move: number } | null): Choice | null {
  if (what === null) {
    return null;
  }
  if ('offer' in what) {
    const o = s.offers.find((x) => x.id === what.offer);
    return o ? forOffer(o, s.drives) : null;
  }
  const c = s.active.find((x) => x.id === what.move);
  return c ? forMove(c, s.drives) : null;
}
