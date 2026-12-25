// The Performance overlay in Build my PC: the machine that runs on the stage has the same numbers as the game's.
import { effect } from '@preact/signals';
import type { JSX, RefObject } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { performanceLens } from '@/app/hover';
import type * as buildmode3d from '../../render/three/buildmode3d';
import { sceneOf } from './buildScene';
import { PerfFeed } from './perfFeed';
import { PerfHud } from './PerfHud';

interface BuildPerfProps {
  stage: buildmode3d.BuildStage;
  root: RefObject<HTMLElement | null>;
  /** A part is in the air or moves, a sheet is open: the numbers wait. */
  covered: boolean;
}

export function BuildPerf({ stage, root, covered }: BuildPerfProps): JSX.Element {
  const scene = useMemo(() => sceneOf(stage, root), [stage, root]),
    feed = useMemo(() => new PerfFeed(), []),
    on = performanceLens.value;
  // (the stage makes a snapshot only for a reader: while the overlay is off there is none)
  useEffect(
    () =>
      on
        ? effect(() => {
            feed.feed(stage.signals.snapshot.value);
          })
        : undefined,
    [on, stage, feed],
  );
  return <PerfHud scene={scene} feed={feed} on={on && !covered} />;
}
