// The line on the tag that says what a change of parts did: programs per minute, power and heat, before and after. It goes away by itself.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { changeSeen } from './changeFeed';
import type * as changes from './partChange';

/** How long the result stays on the screen, ms. */
const SHOWN_MS = 20_000;

const TITLE =
  'The last minute of work before the change, and one minute after it. The programs that come differ too: a small step can be luck.';

interface StepProps {
  from: number;
  to: number;
  unit: string;
  /** Green when it is more, amber when it is less. Power and heat have no such colour: more of them can be fine. */
  tones?: boolean;
}

function Step({ from, to, unit, tones = false }: StepProps): JSX.Element {
  const tone = to > from ? 'up' : 'down';
  return (
    <span class={`cg-step ${tones && to !== from ? tone : ''}`}>
      {from} → <b>{to}</b> {unit}
    </span>
  );
}

export function ChangeNote({ change: { what, before, after } }: { change: changes.PartChange }): JSX.Element {
  const done = after !== null;
  // (the time runs while the line is on the screen: a player who looks at the board does not miss it)
  useEffect(() => {
    const t = done ? globalThis.setTimeout(changeSeen, SHOWN_MS) : undefined;
    return () => {
      globalThis.clearTimeout(t);
    };
  }, [done]);
  return (
    <span class="cg" title={TITLE}>
      <span class="cg-what">{what}</span>
      <span class="cg-steps">
        {after ? (
          <>
            <Step from={before.rate} to={after.rate} unit="programs/min" tones />
            <Step from={before.watts} to={after.watts} unit="W" />
            <Step from={before.hotC} to={after.hotC} unit="°C" />
          </>
        ) : (
          'One minute of work will show what it did'
        )}
      </span>
    </span>
  );
}
