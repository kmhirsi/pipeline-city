// The rules that accept offers for the player: a switch and two numbers for each, what is always checked first, and what they did (ruleRows.ts).
import type { JSX } from 'preact';
import { acceptOrder, setAcceptRule } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { Token } from '@/features/jobs/ui/window/art';
import type { Snapshot } from '@/worker/protocol';
import { choosing } from './contractsState';
import { logRows, ruleRows } from './ruleRows';
import type * as ruleBook from './ruleRows';

function Stepper({ r, step }: { r: ruleBook.RuleRow; step: ruleBook.Step }): JSX.Element {
  const button = (set: ruleBook.Step['less'], icon: 'minus' | 'plus') => (
    <button
      type="button"
      data-cue="ui_click"
      disabled={set === null}
      aria-label={`${r.name}, ${step.label}: ${icon === 'plus' ? 'more' : 'less'}`}
      onClick={() => {
        if (set) {
          setAcceptRule(r.id, set);
        }
      }}
    >
      {icon === 'plus' ? <Icon name="plus" size={12} /> : <span aria-hidden="true">−</span>}
    </button>
  );
  return (
    <div class="cx-step">
      <small>{step.label}</small>
      <span class="cx-nudge">
        {button(step.less, 'minus')}
        <b class="cx-num">{step.text}</b>
        {button(step.more, 'plus')}
      </span>
    </div>
  );
}

function Rule({ r }: { r: ruleBook.RuleRow }): JSX.Element {
  return (
    <article class="cx-rule">
      <button
        type="button"
        role="switch"
        class="cx-switch"
        data-cue="ui_click"
        aria-checked={r.on}
        aria-label={`Accept ${r.name} for me`}
        disabled={!r.known}
        onClick={() => {
          setAcceptRule(r.id, { on: !r.on });
        }}
      >
        <i aria-hidden="true" />
      </button>
      <Token kind={r.id === 'batch' ? 'search' : r.id} />
      <span class="cx-name">
        <b>{r.name}</b>
        <span>{r.sub}</span>
      </span>
      {r.steps.map((step) => (
        <Stepper key={step.label} r={r} step={step} />
      ))}
      <span class="cx-state">
        <b class={`cx-t ${r.state.tone}`}>{r.state.text}</b>
        <span>{r.state.sub}</span>
      </span>
    </article>
  );
}

const CHECKS: readonly [string, string][] = [
  ['It fits', 'A drive or a PC that is on can do it.'],
  ['It is in time', 'By the last known speed, also when all clients of the drive read at once.'],
  ['Nothing is at risk', 'They stop while a contract is one miss from its end.'],
  ['Room stays free', 'A quarter of each drive is kept for jobs.'],
];

function LogLine({ l }: { l: ruleBook.LogRow }): JSX.Element {
  const { open } = l;
  return (
    <li>
      <span>{l.ago}</span>
      <b class={`cx-t ${l.took ? 'ok' : 'warn'}`}>{l.took ? 'Accepted' : 'Skipped'}</b>
      <span class="what">{l.text}</span>
      {open && (
        <span class="cx-open">
          Open for {open.left}
          <button
            type="button"
            class="k-btn sm"
            data-cue="ui_click"
            onClick={() => {
              if (open.data) {
                choosing.value = { offer: Number(open.offer) };
              } else {
                acceptOrder(open.offer);
              }
            }}
          >
            Accept
          </button>
        </span>
      )}
    </li>
  );
}

export function AcceptForMe({ s }: { s: Snapshot }): JSX.Element | null {
  const rules = ruleRows(s),
    log = logRows(s);
  return (
    <section class="cx-part" aria-label="Accept for me">
      <h3>
        Accept for me <small>A skipped offer costs nothing</small>
      </h3>
      {rules.map((r) => (
        <Rule key={r.id} r={r} />
      ))}
      <p class="cx-note">
        <b>Rush orders</b> stay by hand: they need the right part. <b>Jobs from the network</b> are automatic already:
        they come in when a place is free.
      </p>
      <h4>Always checked first</h4>
      <dl class="cx-facts">
        {CHECKS.map(([what, how]) => (
          <div key={what}>
            <dd class="cx-t plain">{what}</dd>
            <dd>{how}</dd>
          </div>
        ))}
      </dl>
      {log.length > 0 && (
        <>
          <h4>What the rules did</h4>
          <ul class="cx-log">
            {log.map((l) => (
              <LogLine key={l.key} l={l} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
