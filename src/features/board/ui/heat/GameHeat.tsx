/* oxlint-disable import/max-dependencies -- the overlay reads the signals of the game: one import for each */
// The Airflow overlay's boxes in the game.
import { effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { airflowLens } from '@/app/hover';
import { dragging, serverSight } from '@/app/interaction';
import { inView, machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { offerNow } from '@/features/economy/ui/progress/next/stops';
import type { HeatFix } from '../../sim/heat/types';
import { GAME_SCENE } from '../perf/gameScene';
import { covered } from '../status/statusView';
import { rackStep, viewStep } from '../viewStepNow';
import { doFix } from './doFix';
import * as boxes from './heatBoxes';
import { HeatFeed } from './heatFeed';
import { HeatPasts } from './heatPasts';
import { HeatHud } from './HeatHud';
import type { HeatLevel, HeatScene } from './heatScene';

function levelNow(): HeatLevel {
  const sight = serverSight.value;
  if (sight !== null) {
    return sight === 'front' || sight === 'rear' ? 'rack' : 'near';
  } else if (rackStep.value === 'here') {
    return 'rack';
  }
  const step = viewStep.value;
  if (step === 'chip') {
    return null;
  }
  return step === 'case' || step === 'board' ? 'near' : 'room';
}

/** Its case, or its place in the rack. */
function homeNow(): string {
  const { inView: id, machines } = machinesView.peek(),
    rack = machines.find((m) => m.id === id)?.rack;
  return rack ? `rack.${rack.id}.u${rack.unit}` : 'case';
}

const SCENE: HeatScene = {
  moved: () => [GAME_SCENE.moved(), levelNow()],
  boxOf: GAME_SCENE.boxOf,
  rectOf: GAME_SCENE.rectOf,
  free: GAME_SCENE.free,
  blocked: GAME_SCENE.blocked,
  level: levelNow,
  home: homeNow,
  boxes: (level) => (level === 'room' ? boxes.roomBoxes : boxes.rackBoxes)(machinesView.value),
};

/** A part has a button only while the player can have it (the same answer as the next step). */
const onFix = (fix: HeatFix, machine: number): (() => void) | null => {
  const s = snapshot.value;
  return fix.do === 'shop' && s !== null && !offerNow(s, fix.id)
    ? null
    : () => {
        doFix(fix, machine);
      };
};

/** (while the player carries a part or a plug the boxes go: they would hide the socket) */
export function GameHeat(): JSX.Element {
  const machine = inView.value,
    pasts = useMemo(() => new HeatPasts(), []),
    feed = useMemo(() => new HeatFeed(pasts.of(machine)), [pasts, machine]);
  useEffect(
    () =>
      effect(() => {
        if (snapshot.value) {
          const now = pasts.time(machine, snapshot.value.baseTick);
          feed.feed(snapshot.value, now);
          for (const { id, heat } of machinesView.peek().machines) {
            if (heat && id !== machine) {
              pasts.of(id).glance(now, heat);
            }
          }
        }
      }),
    [feed, pasts, machine],
  );
  return (
    <HeatHud
      scene={SCENE}
      feed={feed}
      on={airflowLens.value && !covered()}
      away={dragging.value !== null}
      onFix={onFix}
      machine={machine}
    />
  );
}
