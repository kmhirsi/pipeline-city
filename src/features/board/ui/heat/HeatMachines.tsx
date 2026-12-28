/* oxlint-disable import/max-dependencies -- a box joins its words, its button and its line, each in its own module */
// The box of each machine in the Airflow overlay: how hot it is, its hottest part, what holds the heat back and the button that helps.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { focusMachine } from '@/app/machinesView';
import { statusOverlay } from '@/app/statusOverlay';
import { Icon } from '@/core/ui/kit/Icons';
import type { MachineHeat } from '../../sim/heat/types';
import { letThrough } from '../perf/throughPill';
import { useHeld } from '../perf/useHeld';
import type { HeatBox } from './heatBoxes';
import * as fixes from './HeatFix';
import { HeatLead } from './HeatLead';
import type { HeatPlacer } from './heatPlacer';
import * as words from './heatWords';

interface BoxProps {
  b: HeatBox;
  placer: HeatPlacer;
  onFix: fixes.OnFix;
}

const wordOf = ({ heat }: HeatBox): string => (heat ? words.TONE_WORD[heat.tone] : 'Off');
const toneOf = ({ heat }: HeatBox): string => heat?.tone ?? 'off';
const go = (b: HeatBox) => (): void => {
  focusMachine(b.machine);
};

/** The hottest part with its number and its limit. */
function Hottest({ heat }: { heat: MachineHeat }) {
  const { name } = words.KIND[heat.kind];
  return (
    <div class="st-rate ht-rate">
      <span class="st-lab">{heat.tone === 'ok' ? `Hottest: ${name.toLowerCase()}` : name}</span>
      <span class="st-num ht-num">
        {words.deg(heat.tempC)}
        <span class="ht-of">slows at {words.deg(heat.limitC)}</span>
      </span>
    </div>
  );
}

/** How the machine is, while the Status overlay is on too: that overlay has no box of its own then. */
function Status({ of: { word, warnings } }: { of: HeatBox['status'] }) {
  return (
    <p class="st-note ht-status">
      <span>{word}</span>
      {warnings > 0 && (
        <span class="st-warned">
          <Icon name="warn" size={18} />
          {warnings}
        </span>
      )}
    </p>
  );
}

function Full({ b, placer, onFix }: BoxProps) {
  const box = useRef<HTMLElement>(null),
    { heat } = b,
    advice = heat?.advice ?? null,
    { fix = null } = advice ?? {};
  useHeld(placer, `m|${b.key}`, box);
  return (
    <>
      {b.part !== null && <HeatLead placer={placer} of={`m|${b.key}`} tone={toneOf(b)} />}
      <section ref={box} class="st-at st-tag ht-box k-plate" data-tone={toneOf(b)} aria-label={`Heat of ${b.name}`}>
        <span class="ht-ico">
          <Icon name="therm" size={34} />
        </span>
        <div class="st-state">
          <span class="st-lab">{b.name}</span>
          <span class="st-word">{wordOf(b)}</span>
        </div>
        {heat && <Hottest heat={heat} />}
        {heat && advice && (
          <div class="st-note ht-note">
            <span>{words.whyOf(advice, heat.kind)}</span>
            <fixes.HeatFixButton advice={advice} kind={heat.kind} go={fix && onFix(fix, b.machine)} />
          </div>
        )}
        {statusOverlay.value && (heat !== null || b.status.warnings > 0) && <Status of={b.status} />}
      </section>
    </>
  );
}

/** A machine that needs nothing: its name, its word and its number. A click goes to it. */
function Plate({ b, placer }: Omit<BoxProps, 'onFix'>) {
  const box = useRef<HTMLButtonElement>(null),
    chip = b.size === 'chip';
  useHeld(placer, `m|${b.key}`, box);
  useEffect(() => (box.current ? letThrough(box.current) : undefined), []);
  return (
    <button
      ref={box}
      type="button"
      class={`st-at k-plate ${chip ? 'pf-pill chip ht-chip' : 'st-other ht-plate'}`}
      data-tone={toneOf(b)}
      data-cue="ui_click"
      aria-label={`Show ${b.name}: ${wordOf(b)}`}
      onClick={go(b)}
    >
      <Icon name="therm" size={chip ? 15 : 22} class="ht-small" />
      {chip ? (
        <span class="ht-who">{b.name}</span>
      ) : (
        <span class="st-state">
          <span class="st-lab">{b.name}</span>
          <span class="st-word">{wordOf(b)}</span>
        </span>
      )}
      {statusOverlay.value && b.status.warnings > 0 && (
        <span class="st-warned">
          <Icon name="warn" size={18} />
          {b.status.warnings}
        </span>
      )}
      {b.heat && <span class="pf-num">{words.deg(b.heat.tempC)}</span>}
      {!chip && <Icon name="next" size={18} class="st-go" />}
    </button>
  );
}

interface MachinesProps extends Omit<BoxProps, 'b'> {
  boxes: readonly HeatBox[];
}

export function HeatMachines({ boxes, placer, onFix }: MachinesProps): JSX.Element {
  return (
    <>
      {boxes.map((b) =>
        b.size === 'full' ? (
          <Full key={b.key} b={b} placer={placer} onFix={onFix} />
        ) : (
          <Plate key={b.key} b={b} placer={placer} />
        ),
      )}
    </>
  );
}
