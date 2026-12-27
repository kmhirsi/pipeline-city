/* oxlint-disable import/max-dependencies -- the overlay joins the stage and the shelf */
// The Airflow overlay's boxes in Build my PC: the machine that runs on the stage has the same tags and the same card as the game's.
import { effect } from '@preact/signals';
import type { JSX, RefObject } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { airflowLens } from '@/app/hover';
import type * as buildmode3d from '../../render/three/buildmode3d';
import type { HeatFix } from '../../sim/heat/types';
import * as specs from '../../sim/specs';
import { sceneOf } from '../perf/buildScene';
import { stepAt } from '../viewStep';
import { HeatFeed } from './heatFeed';
import { HeatHud } from './HeatHud';
import type { HeatScene } from './heatScene';

interface BuildHeatProps {
  stage: buildmode3d.BuildStage;
  root: RefObject<HTMLElement | null>;
  /** A part is in the air or moves, a sheet is open: the numbers wait. */
  covered: boolean;
  /** Shows a kind of part on the shelf. */
  onShelf: (kind: specs.DeviceKind) => void;
}

function heatSceneOf({ stage, root }: Pick<BuildHeatProps, 'stage' | 'root'>): HeatScene {
  const scene = sceneOf(stage, root);
  return {
    moved: scene.moved,
    boxOf: scene.boxOf,
    rectOf: scene.rectOf,
    free: scene.free,
    blocked: scene.blocked,
    home: () => 'case',
    // (one machine stands there: from any distance it is the open one, but at the die nothing covers it)
    level: () => {
      const box = scene.boxOf('board'),
        r = box && scene.rectOf(box),
        { w, h } = scene.free();
      return r && stepAt(Math.max(r.w / w, r.h / h), false) === 'chip' ? null : 'near';
    },
    boxes: () => [],
  };
}

export function BuildHeat({ stage, root, covered, onShelf }: BuildHeatProps): JSX.Element {
  const scene = useMemo(() => heatSceneOf({ stage, root }), [stage, root]),
    feed = useMemo(() => new HeatFeed(), []),
    on = airflowLens.value;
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
  const onFix = (fix: HeatFix): (() => void) | null => {
    const kind = fix.do === 'shop' ? specs.getSpec(fix.id)?.kind : undefined;
    return kind === undefined
      ? null
      : () => {
          onShelf(kind);
        };
  };
  return <HeatHud scene={scene} feed={feed} on={on && !covered} onFix={onFix} machine={0} />;
}
