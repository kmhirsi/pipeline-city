// The Status overlay (docs/UI.md "Status overlay"): the tag over the PC, its warnings beside the case and the list of the USB keys.
import { useEffect, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { KeyHeap } from '@/features/jobs/ui/KeyHeap';
import type { Snapshot } from '@/worker/game/game';
import { useGameFeed } from '../perf/gameFeed';
import { GamePerf } from '../perf/GamePerf';
import { pcStatus } from './pcStatus';
import { PcTag } from './PcTag';
import { PcWarnings } from './PcWarnings';
import { keysShow, statusView } from './statusView';

/** The world id of the machine's case. */
const CASE = 'case';

/** The machine's tag and warnings. The warnings unfold in the case view, or with a click on the count; the next view starts over. */
function Machine({ s, near, note }: { s: Snapshot; near: boolean; note: JSX.Element | null }) {
  const [asked, setAsked] = useState<boolean | null>(null);
  useEffect(() => {
    setAsked(null);
  }, [near]);
  const pc = pcStatus(s, 'PC 1'),
    open = (asked ?? near) && pc.warnings.length > 0;
  return (
    <>
      <PcTag
        pc={pc}
        anchor={CASE}
        open={open}
        onWarnings={() => {
          setAsked(!open);
        }}
        note={note}
      />
      {open && <PcWarnings warnings={pc.warnings} anchor={CASE} near={near} />}
    </>
  );
}

/** The boxes over the world: the Status overlay's, with a line from the Performance overlay in the room, and that overlay's own. */
export function StatusHud({ s }: { s: Snapshot }): JSX.Element {
  const view = statusView.value,
    { feed, slowed } = useGameFeed();
  return (
    <>
      {view !== null && (
        <div class="st-hud">
          <Machine
            s={s}
            near={view === 'case'}
            note={view === 'room' && slowed !== null ? <span class="pf-slowed">{slowed}</span> : null}
          />
          {keysShow() && <KeyHeap s={s} beside={CASE} />}
        </div>
      )}
      <GamePerf feed={feed} />
    </>
  );
}
