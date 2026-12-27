// The marks of the servers of the racks that are not in view: a part of the Status overlay, in the room and at a rack (`rackMarks`).
import type { JSX } from 'preact';
import { dragging } from '@/app/interaction';
import { focusMachine, machinesView } from '@/app/machinesView';
import type { Alert } from '../../sim/alerts/types';
import { GAME_SCENE } from '../perf/gameScene';
import { rackMarks } from '../status/statusView';
import { AlertBadges } from './AlertBadges';
import { rackAlerts, serverOf } from './rackAlerts';

const goTo = (a: Alert): boolean => {
  focusMachine(serverOf(a));
  return true;
};

export function RackBadges(): JSX.Element {
  const { machines, inView } = machinesView.value;
  return (
    <AlertBadges
      scene={GAME_SCENE}
      alerts={rackAlerts(machines, inView)}
      on={rackMarks.value && dragging.value === null}
      onPick={goTo}
    />
  );
}
