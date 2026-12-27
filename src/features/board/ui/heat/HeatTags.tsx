// The tags of the parts in the Airflow overlay: a small one with the temperature, and a larger one with the name for a part near its limit.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import type { HeatPart } from '../../sim/heat/types';
import { letThrough } from '../perf/throughPill';
import { useHeld } from '../perf/useHeld';
import { HeatLead } from './HeatLead';
import * as models from './heatModel';
import type { HeatPlacer } from './heatPlacer';
import * as words from './heatWords';

function HeatTag({ part, placer }: { part: HeatPart; placer: HeatPlacer }) {
  const box = useRef<HTMLButtonElement>(null),
    id = models.tagOf(part),
    { name, icon } = words.KIND[part.kind],
    hot = part.tone !== 'ok';
  useHeld(placer, `t|${id}`, box);
  useEffect(() => (box.current ? letThrough(box.current) : undefined), []);
  const show = (on: boolean) => (): void => {
    placer.tip.value = on ? id : null;
  };
  return (
    <>
      {hot && <HeatLead placer={placer} of={`t|${id}`} tone={part.tone} />}
      <button
        ref={box}
        type="button"
        class={`st-at pf-pill k-plate ${hot ? 'case slow' : 'chip'} ht-tag`}
        data-tone={part.tone}
        aria-label={`${name}: ${words.deg(part.tempC)}, slows at ${words.deg(part.limitC)}`}
        onMouseEnter={show(true)}
        onMouseLeave={show(false)}
        onFocus={show(true)}
        onBlur={show(false)}
        onClick={show(true)}
      >
        <Icon name={icon} size={hot ? 19 : 15} />
        {hot && <span class="ht-who">{name}</span>}
        <span class={hot ? 'pf-num' : 'pf-count'}>{words.deg(part.tempC)}</span>
      </button>
    </>
  );
}

/** The two ends of the colours on the parts. */
function HeatScale({ ends, placer }: { ends: readonly [number, number]; placer: HeatPlacer }) {
  const box = useRef<HTMLParagraphElement>(null);
  useHeld(placer, 'scale', box);
  return (
    <p ref={box} class="st-at ht-scale" aria-hidden="true">
      {words.deg(ends[0])}
      <span class="ht-colours" />
      {words.deg(ends[1])}
    </p>
  );
}

interface TagsProps {
  m: models.HeatModel;
  placer: HeatPlacer;
  ends: readonly [number, number] | null;
}

export function HeatTags({ m, placer, ends }: TagsProps): JSX.Element {
  return (
    <>
      {m.items.map((p) => (
        <HeatTag key={models.tagOf(p)} part={p} placer={placer} />
      ))}
      {ends && <HeatScale ends={ends} placer={placer} />}
    </>
  );
}
