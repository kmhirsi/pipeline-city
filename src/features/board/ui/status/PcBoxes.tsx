/* oxlint-disable import/max-dependencies -- the boxes of every machine, each in its own module */
// The boxes of the machines in the Status overlay: the tag of the one in view, its warnings when they are open, and the small plates of the others.
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { inView, nameInView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/game/game';
import type { Alert } from '../../sim/alerts/types';
import { usePhone } from '../buildhooks';
import { OtherPcs } from './OtherPcs';
import { pcStatus } from './pcStatus';
import { PcTag } from './PcTag';
import { PcWarnings } from './PcWarnings';
import { rackInView } from './statusView';

interface PcBoxesProps {
  s: Snapshot;
  alerts: readonly Alert[];
  /** The world id of the case they stand at. */
  anchor: string;
  /** The case view, or a server's rack; else the room view. */
  near: boolean;
  note: JSX.Element | null;
}

/**
 * The machine's tag and warnings. The warnings unfold in the case view (not on a phone: they would lie over the case and its marks), or with a click on the
 * count; the next view starts over. In the first build they stay folded: the guide's card says what comes next, and they would lie behind it.
 */
export function PcBoxes({ s, alerts, anchor, near, note }: PcBoxesProps): JSX.Element {
  const [asked, setAsked] = useState<boolean | null>(null),
    phone = usePhone();
  useEffect(() => {
    setAsked(null);
  }, [near]);
  const pc = pcStatus(s, { id: inView.value, name: nameInView.value }, alerts),
    // (a rack fills its view: over it they unfold on a click only)
    open = (asked ?? (near && !phone && s.progress.poweredOn && rackInView.value === null)) && pc.warnings.length > 0;
  return (
    <>
      <PcTag
        pc={pc}
        anchor={anchor}
        open={open}
        onWarnings={() => {
          setAsked(!open);
        }}
        note={note}
      />
      {open && <PcWarnings warnings={pc.warnings} anchor={anchor} near={near} />}
      {/* (last: they keep clear of the tag and of the warnings) */}
      <OtherPcs near={near} />
    </>
  );
}
