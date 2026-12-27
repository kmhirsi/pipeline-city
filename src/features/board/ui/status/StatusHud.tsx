/* oxlint-disable import/max-dependencies -- the boxes of every overlay, each in its own module */
// The Status overlay (docs/UI.md "Status overlay"): the tag over the PC, its warnings beside the case, their marks on the parts and the list of the USB keys.
import type { JSX } from 'preact';
import { inView } from '@/app/machinesView';
import { KeyHeap } from '@/features/jobs/ui/KeyHeap';
import type { Snapshot } from '@/worker/game/game';
import { gameAlerts } from '../alerts/gameAlerts';
import { GameBadges } from '../alerts/GameBadges';
import { GameHeat } from '../heat/GameHeat';
import { useGameFeed } from '../perf/gameFeed';
import { GamePerf } from '../perf/GamePerf';
import { PcBoxes } from './PcBoxes';
import { keysShow, rackInView, statusView } from './statusView';

/** The world id of the PC's case in focus. */
const CASE = 'case';

/** The boxes over the world: the Status overlay's with its marks, a line from the Performance overlay in the room, and that overlay's own. */
export function StatusHud({ s }: { s: Snapshot }): JSX.Element {
  const view = statusView.value,
    { feed, slowed } = useGameFeed(),
    alerts = gameAlerts(s);
  return (
    <>
      <GameBadges alerts={alerts.marks} />
      {view !== null && (
        <div class="st-hud">
          {/* (over the rack a server is in: over its own front the tag would hide the server above it) */}
          {/* (the question "Turn off?" and the open warnings are of one machine: the next one starts over) */}
          <PcBoxes
            key={inView.value}
            s={s}
            alerts={alerts.list}
            anchor={rackInView.value ?? CASE}
            near={view === 'case'}
            note={view === 'room' && slowed !== null ? <span class="pf-slowed">{slowed}</span> : null}
          />
          {keysShow() && <KeyHeap s={s} beside={CASE} />}
        </div>
      )}
      <GamePerf feed={feed} />
      <GameHeat />
    </>
  );
}
