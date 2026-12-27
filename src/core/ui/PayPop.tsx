// "+$88" under the Cash read-out when a client pays. Jobs that are paid close together add up in one pop, so a fast machine shows one sum and
// not a stream of them. It comes and goes by CSS (`.pay-pop` in shell.css); with reduced motion it just stands there for the same time.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { snapshot } from '../../app/store';
import { fmtMoney } from './logic';
import { addPay, markOf, paidSince, payNote } from './payLogic';

type Snap = NonNullable<typeof snapshot.value>;
type Pay = ReturnType<typeof addPay>;

/** How long a pop stands (the `--d-hold` animation is out of sight by then), and how long more pay joins it, in ms. */
const STAND_MS = 2500,
  JOIN_MS = 900;

interface Pop {
  pay: Pay;
  since: number;
}

const joined = (old: Pop | null, pay: Pay, now: number): Pop =>
  old && now - old.since < JOIN_MS ? { pay: addPay(old.pay, pay), since: old.since } : { pay, since: now };

export function PayPop({ s }: { s: Snap }): JSX.Element | null {
  const markRef = useRef(markOf(s));
  const [pop, setPop] = useState<Pop | null>(null);
  useEffect(() => {
    const pay = paidSince(markRef.current, s);
    markRef.current = markOf(s);
    if (pay) {
      setPop((old) => joined(old, pay, performance.now()));
    }
  }, [s]);
  const since = pop?.since;
  useEffect(() => {
    const id = setTimeout(() => {
      setPop(null);
    }, STAND_MS);
    return () => {
      clearTimeout(id);
    };
  }, [since]);
  if (!pop) {
    return null;
  }
  const note = payNote(pop.pay);
  return (
    <span
      key={pop.since}
      class={`pay-pop ${pop.pay.late === pop.pay.jobs ? 'late' : ''}`}
      data-hud="paid"
      aria-hidden="true"
    >
      +{fmtMoney(pop.pay.amount)}
      {note !== '' && <small>{note}</small>}
    </span>
  );
}
