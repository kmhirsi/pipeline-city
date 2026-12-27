/* oxlint-disable import/max-dependencies -- the card joins its plot, its steps, its words and its button */
// The cards of the Airflow overlay: the one beside the open machine with its plot, and the small one of a tag.
import type { ComponentChildren, JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import type { HeatAdvice, HeatPart } from '../../sim/heat/types';
import { Bar } from '../perf/PerfPill';
import { useHeld } from '../perf/useHeld';
import * as fixes from './HeatFix';
import type { Sample } from './heatHistory';
import { HeatLead } from './HeatLead';
import * as models from './heatModel';
import type { HeatPlacer } from './heatPlacer';
import { HeatPlot } from './HeatPlot';
import { plotOf } from './plotLines';
import * as words from './heatWords';
import { useSettle } from './useSettle';

type HeatModel = models.HeatModel;

interface CardProps {
  m: HeatModel;
  part: HeatPart;
  placer: HeatPlacer;
}

function Top({ part, small }: { part: HeatPart; small: boolean }) {
  const { name } = words.KIND[part.kind];
  return (
    <div class="pf-top">
      <Icon name="therm" size={24} />
      <span class="pf-name">{small || part.tone !== 'ok' ? name : `Hottest: ${name.toLowerCase()}`}</span>
      <span class="pf-num">{words.deg(part.tempC)}</span>
    </div>
  );
}

/** Each step of the heat's way with the degrees it costs, beside the largest. */
function Steps({ m, part }: Omit<CardProps, 'placer'>) {
  const rows = models.stepsOf(m, part),
    most = Math.max(1, ...rows.map((r) => r.degC));
  return (
    <>
      <h3 class="pf-head">Where the heat is held back</h3>
      <ul class="pf-time">
        {rows.map((r) => (
          <li key={r.label} class={r.most ? 'slow' : ''}>
            <span>{r.label}</span>
            <Bar share={r.degC / most} />
            <b>{words.deg(r.degC)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Why({ m, part, advice }: Omit<CardProps, 'placer'> & { advice: HeatAdvice }) {
  const settles = useSettle(m, part, advice);
  return (
    <p class="ht-why">
      {words.whyOf(advice, part.kind)}. {words.promiseOf(advice, part, settles)}
    </p>
  );
}

interface FrameProps extends CardProps {
  place: 'card' | 'tip';
  children: ComponentChildren;
}

function Frame({ part, placer, place, children }: Omit<FrameProps, 'm'>) {
  const box = useRef<HTMLElement>(null);
  useHeld(placer, place, box);
  return (
    <section
      ref={box}
      class={`st-at pf-card ht-card k-plate ${part.tone === 'ok' ? '' : 'slow'} ${place}`}
      data-tone={part.tone}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- the card beside a tag is the tag's tooltip
      role={place === 'tip' ? 'tooltip' : undefined}
      aria-label={words.KIND[part.kind].name}
    >
      <Top part={part} small={place === 'tip'} />
      {children}
    </section>
  );
}

interface MainProps extends Omit<CardProps, 'part'> {
  samples: readonly Sample[];
  /** The machine in view. */
  machine: number;
  onFix: fixes.OnFix;
}

/** The hottest part of the open machine: its last minutes, the way of its heat, what helps. */
export function HeatCard({ m, placer, samples, machine, onFix }: MainProps): JSX.Element | null {
  const { top, advice, from } = m,
    tag = top && models.tagOf(top),
    roomC = Math.round(from.airC);
  const plot = useMemo(
    () => (top && tag !== null ? plotOf(samples, { part: top, tag, roomC }) : null),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the part is made again with each snapshot: its tag names it
    [samples, tag, roomC],
  );
  if (!top) {
    return null;
  }
  return (
    <>
      <HeatLead placer={placer} of="card" tone={top.tone} />
      <Frame part={top} placer={placer} place="card">
        {plot && <HeatPlot plot={plot} limitC={top.limitC} />}
        <Steps m={m} part={top} />
        {advice ? <Why m={m} part={top} advice={advice} /> : <p class="ht-why">No part is near its limit.</p>}
        {advice && (
          <fixes.HeatFixButton advice={advice} kind={top.kind} wide go={advice.fix && onFix(advice.fix, machine)} />
        )}
      </Frame>
    </>
  );
}

/** One part: its limit, the way of its heat, what holds it back. */
export function HeatTip({ m, part, placer }: CardProps): JSX.Element {
  const advice = models.adviceOn(m, part);
  return (
    <Frame part={part} placer={placer} place="tip">
      <p class="pf-cap">slows at {words.deg(part.limitC)}</p>
      <Steps m={m} part={part} />
      {advice && <p class="ht-why">{words.whyOf(advice, part.kind)}.</p>}
    </Frame>
  );
}
