// The line from a box of the Airflow overlay to the thing it speaks of, with a ring at its end. The placer shows both.
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { useHeld } from '../perf/useHeld';
import type { HeatPlacer } from './heatPlacer';

export function HeatLead({ placer, of, tone }: { placer: HeatPlacer; of: string; tone: string }): JSX.Element {
  const line = useRef<HTMLElement>(null),
    ring = useRef<HTMLElement>(null);
  useHeld(placer, `line|${of}`, line);
  useHeld(placer, `dot|${of}`, ring);
  return (
    <>
      <i ref={line} class="st-at pf-line ht-line" data-tone={tone} aria-hidden="true" />
      <i ref={ring} class="st-at ht-ring" data-tone={tone} aria-hidden="true" />
    </>
  );
}
