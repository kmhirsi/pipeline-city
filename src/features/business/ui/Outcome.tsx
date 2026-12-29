// What the campaign that is picked should change: the shop now and then, whether that pays, whether the machines have time for it, and the button.

import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { promote, stopPromotion } from '@/app/store';
import { CLIENT_TYPES } from '../sim/clientTypes';
import type { CampaignPlan, CampaignSnap, MarketSnap, NowSnap, Plan, TypeSnap } from '../sim/snapTypes';
import { verdictOf } from '../sim/verdict';
import * as fmt from './format';
import * as outcome from './outcome';
import { Choices } from './parts';

const nameOf = (c: Pick<CampaignSnap, 'type'>): string => CLIENT_TYPES[c.type].name;

/** Better, worse or the same, as a colour; a difference that rounds away has none. */
const toneOf = (now: number, then: number): string => {
  if (Math.abs(then - now) < 0.05 * Math.max(Math.abs(now), 0.2)) {
    return '';
  }
  return then > now ? 'ok' : 'warn';
};

function Line({
  label,
  now,
  then,
  tone = '',
}: Record<'label' | 'now' | 'then', string> & { tone?: string }): JSX.Element {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{now}</td>
      <td>
        <b class={tone}>{then}</b>
      </td>
    </tr>
  );
}

function Compare({
  t,
  now,
  plan,
  heads,
}: {
  t: TypeSnap;
  now: NowSnap;
  plan: Plan;
  heads: readonly [string, string];
}): JSX.Element {
  const others = now.jobs - t.jobs;
  return (
    <table class="lap-ba">
      <thead>
        <tr>
          <th scope="col">A minute</th>
          <th scope="col">{heads[0]}</th>
          <th scope="col">{heads[1]}</th>
        </tr>
      </thead>
      <tbody>
        <Line
          label={`${CLIENT_TYPES[t.id].name} jobs`}
          now={fmt.rate(t.jobs)}
          then={fmt.rate(plan.jobs)}
          tone={toneOf(t.jobs, plan.jobs)}
        />
        <Line
          label="Other jobs"
          now={fmt.rate(others)}
          then={fmt.rate(plan.others)}
          tone={toneOf(others, plan.others)}
        />
        <Line label="Machine time in use" now={fmt.percent(now.busy)} then={fmt.percent(plan.busy)} />
        <Line label="Reputation" now={now.rep.toFixed(1)} then={plan.rep.toFixed(1)} tone={toneOf(now.rep, plan.rep)} />
        <Line label="Campaigns cost" now={fmt.dollars(now.cost)} then={fmt.dollars(plan.cost)} />
      </tbody>
    </table>
  );
}

function Words({ said, big = false }: { said: outcome.Said; big?: boolean }): JSX.Element {
  return (
    <div class={`lap-verdict ${said.tone}`}>
      <b class={big ? 'lap-big' : ''}>{said.head}</b>
      <p>{said.text}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ComponentChildren }): JSX.Element {
  return (
    <section class="lap-res" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

const NOTE = 'Full effect after about 10 min. Judge it after 15.';

/** The campaign that runs for this type, at the budget it has: what the shop is without it. */
function Runs({ m, t, own, stop }: { m: MarketSnap; t: TypeSnap; own: CampaignSnap; stop: Plan }): JSX.Element {
  // (what it brings is what its end takes away)
  const worth: Plan = { ...stop, gain: stop.gain === null ? null : -stop.gain };
  return (
    <Panel title={`The ${nameOf(own)} campaign runs`}>
      <Compare t={t} now={m.now} plan={stop} heads={['With it', 'Without']} />
      <Words big said={outcome.verdictWords(t, worth)} />
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        onClick={() => {
          stopPromotion(own.id);
        }}
      >
        Stop the {nameOf(own)} campaign
      </button>
    </Panel>
  );
}

/** Both places are taken: which campaign makes room. */
function Places({ m, id, set }: { m: MarketSnap; id: number; set: (id: number) => void }): JSX.Element {
  return (
    <div>
      <p>Two campaigns run, and that is the limit. This one takes the place of:</p>
      <Choices
        label="The campaign that stops for it"
        class="k2"
        value={id}
        onPick={set}
        choices={outcome.runningNow(m).map((c) => ({ value: c.id, body: <b>{nameOf(c)}</b> }))}
      />
    </div>
  );
}

function startText(
  t: TypeSnap,
  plan: CampaignPlan,
  at: { cost: string; own: boolean; out: string | undefined },
): string {
  const verdict = verdictOf(t, plan);
  if (at.own) {
    return `Change to ${at.cost} a minute`;
  }
  if (at.out !== undefined) {
    return `Replace ${at.out} for ${at.cost} a minute`;
  }
  return `${verdict === 'loses' || verdict === 'cannot' ? 'Start anyway' : 'Start'} for ${at.cost} a minute`;
}

export function Outcome({ m, t, budget }: { m: MarketSnap; t: TypeSnap; budget: number }): JSX.Element | null {
  const [place, setPlace] = useState<number | null>(null);
  const { name } = CLIENT_TYPES[t.id];
  const running = outcome.runningNow(m);
  const own = running.find((c) => c.type === t.id);
  const out = running.find((c) => c.id === place) ?? running.at(0);
  const plans = t.campaigns.filter((p) => p.budget === budget);
  const plan = plans.find((p) => p.replaces === out?.id) ?? plans[0];
  const dollars = m.budgets[budget] ?? 0;
  if (!plan) {
    return null;
  }
  if (!t.here) {
    return (
      <Panel title="If you start this">
        <p>
          No {name} clients come now{t.id === 'web' ? ': they need an internet plan' : ''}.
        </p>
      </Panel>
    );
  }
  if (own?.budget === dollars && t.stop) {
    return <Runs m={m} t={t} own={own} stop={t.stop} />;
  }
  const verdict = verdictOf(t, plan);
  const isRisk = verdict === 'loses' || verdict === 'cannot';
  return (
    <Panel title={own ? 'If you change this' : 'If you start this'}>
      {plan.replaces !== null && <Places m={m} id={plan.replaces} set={setPlace} />}
      <Compare t={t} now={m.now} plan={plan} heads={own ? ['As it is', 'Changed'] : ['Without it', 'With it']} />
      <Words big said={outcome.verdictWords(t, plan)} />
      {verdict !== 'cannot' && <Words said={outcome.reasonWords(plan, m.now, name)} />}
      <p class="lap-note">{NOTE}</p>
      <button
        type="button"
        class={`k-btn ${isRisk ? 'risk' : 'primary'}`}
        data-cue="ui_click"
        onClick={() => {
          promote(t.id, budget, plan.replaces ?? undefined);
        }}
      >
        {startText(t, plan, {
          cost: fmt.dollars(dollars),
          own: own !== undefined,
          out: plan.replaces !== null && out ? nameOf(out) : undefined,
        })}
      </button>
    </Panel>
  );
}
