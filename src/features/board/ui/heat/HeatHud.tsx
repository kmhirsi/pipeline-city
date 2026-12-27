/* oxlint-disable import/max-dependencies -- the overlay puts its boxes together: one import for each */
// The boxes and the tags of the Airflow overlay (docs/render/air.md "The boxes and the tags"): one box at each machine in the room, and in the open machine a tag
// on each part with the card of the hottest one.
import { computed, effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { heatEnds } from '@/app/hover';
import { useHeld } from '../perf/useHeld';
import * as machines from './heatBoxes';
import { HeatCard, HeatTip } from './HeatCard';
import type { HeatFeed } from './heatFeed';
import type { OnFix } from './HeatFix';
import { HeatMachines } from './HeatMachines';
import * as models from './heatModel';
import { HeatPlacer } from './heatPlacer';
import type { HeatLevel, HeatScene } from './heatScene';
import { HeatTags } from './HeatTags';

interface HudProps {
  scene: HeatScene;
  feed: HeatFeed;
  /** The overlay is on and nothing covers the world. */
  on: boolean;
  /** The player's hand carries something: the boxes go until it lets go. */
  away?: boolean;
  onFix: OnFix;
  /** The id of the machine in view. */
  machine: number;
}

/** The boxes, a new list only when one of them shows something else. */
function boxesOf(scene: HeatScene, level: () => HeatLevel): () => readonly machines.HeatBox[] {
  let last: readonly machines.HeatBox[] = [],
    key = '';
  return () => {
    const at = level(),
      now = at === 'room' || at === 'rack' ? scene.boxes(at) : [],
      k = machines.boxesKey(now);
    if (k !== key) {
      key = k;
      last = now;
    }
    return last;
  };
}

/** What the placer must measure again for: the machines that stand there and the parts in the open one. */
const thingsIn = (boxes: readonly machines.HeatBox[], model: models.HeatModel | null): string =>
  [...boxes.map((b) => `${b.at} ${b.part ?? ''}`), ...(model?.items.map((p) => models.tagOf(p)) ?? [])].join(' ');

function usePlacer({ scene, feed, on }: HudProps) {
  const { placer, boxes } = useMemo(() => {
    // (the boxes need the level, which the placer keeps)
    const made: { placer: HeatPlacer | null } = { placer: null },
      list = computed(boxesOf(scene, () => made.placer?.level.value ?? null));
    const own = new HeatPlacer(scene, { boxes: list, model: feed.now });
    made.placer = own;
    return { placer: own, boxes: list };
  }, [scene, feed]);
  useEffect(() => {
    if (!on) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- noImplicitReturns needs the value
      return undefined;
    }
    feed.want(true);
    let things = '';
    const stop = effect(() => {
      // Read the signals so that the effect runs again when one of them changes.
      const watched = [scene.moved(), placer.tip.value],
        now = thingsIn(boxes.value, feed.now.value);
      if (now !== things) {
        things = now;
        placer.renew();
      }
      if (watched.length > 0) {
        placer.update();
      }
    });
    return () => {
      stop();
      feed.want(false);
      placer.stop();
    };
  }, [on, scene, feed, placer, boxes]);
  return { placer, boxes };
}

/** The machine is off: no part is warm. */
function MachineOff({ placer }: { placer: HeatPlacer }) {
  const box = useRef<HTMLParagraphElement>(null);
  useHeld(placer, 'off', box);
  return (
    <p ref={box} class="st-at pf-off k-plate">
      Turn the machine on to see its heat
    </p>
  );
}

function Near({ feed, placer, onFix, machine }: Pick<HudProps, 'feed' | 'onFix' | 'machine'> & { placer: HeatPlacer }) {
  const m = feed.now.value,
    // (the card says all of the hottest part: its tag has no second one)
    tip = m?.items.find((p) => p !== m.top && models.tagOf(p) === placer.tip.value);
  if (!m) {
    return null;
  }
  if (!m.powered) {
    return <MachineOff placer={placer} />;
  }
  return (
    <>
      <HeatTags m={m} placer={placer} ends={heatEnds.value} />
      <HeatCard m={m} placer={placer} samples={feed.samples.value} machine={machine} onFix={onFix} />
      {tip && <HeatTip key={models.tagOf(tip)} m={m} part={tip} placer={placer} />}
    </>
  );
}

export function HeatHud(props: HudProps): JSX.Element | null {
  const { on, away = false, feed, onFix, machine } = props,
    { placer, boxes } = usePlacer(props),
    level = placer.level.value;
  if (!on || level === null) {
    return null;
  }
  return (
    <div class={`st-hud pf-hud ht-hud ${away ? 'away' : ''}`}>
      <div key={level} class="pf-level">
        {level === 'near' ? (
          <Near feed={feed} placer={placer} onFix={onFix} machine={machine} />
        ) : (
          <HeatMachines boxes={boxes.value} placer={placer} onFix={onFix} />
        )}
      </div>
    </div>
  );
}
