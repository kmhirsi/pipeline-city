// The heat in the Machine window's first line: the words and the button of the Airflow overlay, for the hottest part. Pure.
import type { HeatModel } from '../heat/heatModel';
import { fixLabel, KIND, whyOf } from '../heat/heatWords';
import type { LeadIn } from './leadModel';

/** "Graphics card" in the middle of a sentence; "AI card" keeps its capitals. */
const inside = (name: string): string => name.replace(/^[A-Z](?=[a-z])/u, (c) => c.toLowerCase());

export function heatSaid({ top, advice }: HeatModel): LeadIn['heat'] {
  if (top === null || advice === null || top.tone === 'ok') {
    return null;
  }
  const bad = top.tone === 'bad';
  return {
    head: `The ${inside(KIND[top.kind].name)} is ${bad ? 'too hot' : 'nearly too hot'}.`,
    why: whyOf(advice, top.kind),
    label: fixLabel(advice, top.kind),
    fix: advice.fix,
    bad,
  };
}
