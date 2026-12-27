// The marks of the alerts in the game: a part of the Status overlay, from the case view to the chip (`badgesShow`).
import type { JSX } from 'preact';
import { dragging } from '@/app/interaction';
import type { Alert } from '../../sim/alerts/types';
import { GAME_SCENE } from '../perf/gameScene';
import { badgesShow } from '../status/statusView';
import { AlertBadges } from './AlertBadges';
import { pickAlert } from './pickAlert';
import { RackBadges } from './RackBadges';

/** (while the hand carries a part or a plug the marks go: they would hide the socket) */
export const GameBadges = ({ alerts }: { alerts: readonly Alert[] }): JSX.Element => (
  <>
    <AlertBadges
      scene={GAME_SCENE}
      alerts={alerts}
      on={badgesShow.value && dragging.value === null}
      onPick={pickAlert}
    />
    <RackBadges />
  </>
);
