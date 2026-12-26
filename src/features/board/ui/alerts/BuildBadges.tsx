// The marks of the alerts in Build my PC.
import type { JSX, RefObject } from 'preact';
import { useMemo } from 'preact/hooks';
import { airflowLens, powerLens } from '@/app/hover';
import type { Alert } from '../../sim/alerts/types';
import type * as buildmode3d from '../../render/three/buildmode3d';
import { sceneOf } from '../perf/buildScene';
import { AlertBadges } from './AlertBadges';

type Stage = buildmode3d.BuildStage;

/** What a click on an alert does: its part is picked, or the shelf shows the parts that are missing. */
const pickIn =
  (stage: Stage, onShelf: (kind: string) => void) =>
  ({ part, wants }: Alert): boolean => {
    if (part !== null) {
      stage.select(part);
    } else if (wants !== null) {
      onShelf(wants);
    }
    return part !== null || wants !== null;
  };

interface BuildBadgesProps {
  stage: Stage;
  root: RefObject<HTMLElement | null>;
  /** A part is in the air or moves, a sheet is open: the marks wait. */
  covered: boolean;
  onShelf: (kind: string) => void;
}

export function BuildBadges({ stage, root, covered, onShelf }: BuildBadgesProps): JSX.Element {
  const scene = useMemo(() => sceneOf(stage, root), [stage, root]);
  void stage.status.value; // (the alerts wait while a job runs: they are worked out again at its end)
  return (
    <AlertBadges
      scene={scene}
      alerts={stage.alerts}
      on={!covered && !powerLens.value && !airflowLens.value}
      onPick={pickIn(stage, onShelf)}
    />
  );
}
