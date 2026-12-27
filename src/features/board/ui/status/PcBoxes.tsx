// One machine's boxes in the Status overlay: its tag, and its warnings when they are open.
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { inView, nameInView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/game/game';
import type { Alert } from '../../sim/alerts/types';
import { usePhone } from '../buildhooks';
import { pcStatus } from './pcStatus';
import { PcTag } from './PcTag';
import { PcWarnings } from './PcWarnings';

interface PcBoxesProps {
  s: Snapshot;
  alerts: readonly Alert[];
  /** The world id of the case they stand at. */
  anchor: string;
  /** The case view; else the room view. */
  near: boolean;
  note: JSX.Element | null;
}

/**
 * The machine's tag and warnings. The warnings unfold in the case view (not on a phone: they would lie over the case and its marks), or with a click on the
 * count; the next view starts over.
 */
export function PcBoxes({ s, alerts, anchor, near, note }: PcBoxesProps): JSX.Element {
  const [asked, setAsked] = useState<boolean | null>(null),
    phone = usePhone();
  useEffect(() => {
    setAsked(null);
  }, [near]);
  const pc = pcStatus(s, { id: inView.value, name: nameInView.value }, alerts),
    open = (asked ?? (near && !phone)) && pc.warnings.length > 0;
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
    </>
  );
}
