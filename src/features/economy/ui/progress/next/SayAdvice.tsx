// An advice as the first line of a page (`core/ui/kit/say`): the same words and the same button as the line under the level.
import type { JSX } from 'preact';
import { inView } from '@/app/machinesView';
import { fmtMoney } from '@/core/ui/logic';
import { Say } from '@/core/ui/kit/say/Say';
import type { Fix } from './advice';
import { press } from './nextGo';
import { adviceAt } from './nextNow';

const labelOf = ({ label, price }: Fix): string => (price === undefined ? label : `${label} ${fmtMoney(price)}`);

/** The first advice about the machine in view; `children` while there is none. */
export function SayAdvice({ children }: { children: JSX.Element }): JSX.Element {
  const advice = adviceAt(inView.value);
  return advice ? (
    <Say
      tone={advice.weight === 'stopped' ? 'bad' : 'warn'}
      head={`${advice.head}.`}
      text={advice.why}
      label={advice.fix && labelOf(advice.fix)}
      go={() => {
        press(advice);
      }}
    />
  ) : (
    children
  );
}
