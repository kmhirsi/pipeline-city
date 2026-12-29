// The contracts that the player has taken: for each the true state, one button, and four facts (dataRow.ts, orderRow.ts).
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { Token } from '@/features/jobs/ui/window/art';
import { atTop } from './atTop';
import type { Fact } from './facts';
import type { Row } from './rowTypes';
import { runAct } from './runAct';

export const Facts = ({ facts }: { facts: readonly Fact[] }): JSX.Element => (
  <dl class="cx-facts">
    {facts.map((f) => (
      <div key={f.label}>
        <dt>{f.label}</dt>
        <dd class={`cx-t ${f.tone}`}>{f.text}</dd>
        {f.sub !== '' && <dd>{f.sub}</dd>}
      </div>
    ))}
  </dl>
);

function Progress({ r }: { r: Row }): JSX.Element {
  return (
    <div class="cx-got">
      <span>
        <b>{r.got}</b> {r.all}
      </span>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a drawn bar in the look of the window */}
      <i class="jw-bar" role="img" aria-label={`${Math.round(r.progress * 100)}% done`}>
        <u style={{ width: `${r.progress * 100}%` }} />
      </i>
      <span>{r.left}</span>
    </div>
  );
}

function OneRow({ r }: { r: Row }): JSX.Element {
  return (
    <article class={`cx-row ${r.state.tone}`}>
      <header>
        <Token kind={r.kind} />
        <span class="cx-name">
          <b>{r.title}</b>
          <span>{r.sub}</span>
        </span>
        <span class="cx-state">
          <b class={`cx-t ${r.state.tone}`}>
            <i aria-hidden="true" /> {r.state.text}
          </b>
          <span>{r.state.cause}</span>
        </span>
        <Progress r={r} />
        <button
          type="button"
          class={`k-btn sm${r.cures ? ' primary' : ''}`}
          data-cue="ui_click"
          aria-label={`${r.act.label}: ${r.title}, ${r.sub}`}
          title={r.act.does === 'stop' ? 'Give the order back: no bonus, no penalty' : undefined}
          onClick={() => {
            runAct(r.act);
          }}
        >
          {r.act.does === 'move' && <Icon name="move" size={14} />}
          {r.act.label}
        </button>
      </header>
      <Facts facts={r.facts} />
    </article>
  );
}

export function RowList({ rows }: { rows: readonly Row[] }): JSX.Element {
  return (
    <section class="cx-part" aria-label="Your contracts" ref={atTop}>
      <h3>Your contracts</h3>
      {rows.length === 0 ? (
        <p class="cx-none">You have none now. Take an offer, or let a rule take them for you.</p>
      ) : (
        rows.map((r) => <OneRow key={r.key} r={r} />)
      )}
    </section>
  );
}
