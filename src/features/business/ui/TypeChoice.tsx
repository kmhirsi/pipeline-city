// The first choice of the marketing screen: the types of client, each with what comes now and whether the machines have time for more.

import type { JSX } from 'preact';
import { CLIENT_TYPES } from '../sim/clientTypes';
import type { MarketSnap, TypeSnap } from '../sim/snapTypes';
import type { ClientType } from '../sim/types';
import { typeState } from './facts';
import * as fmt from './format';
import { TYPE_ICON } from './glyphs';
import { laptopType } from './laptopState';
import { runningNow } from './outcome';
import { Choices, Glyph } from './parts';

const noneNow = (id: ClientType): string => (id === 'web' ? 'needs an internet plan' : 'none now');

/** One type of client as a row: what comes, what it pays, and whether the machines have time for more. */
function TypeCells({ t, runs }: { t: TypeSnap; runs: boolean }): JSX.Element {
  const state = typeState(t);
  return (
    <>
      <span class="lap-who">
        <Glyph name={TYPE_ICON[t.id]} />
        <b>{CLIENT_TYPES[t.id].name}</b>
        {runs && <small class="lap-tone ok">runs</small>}
      </span>
      {t.here ? (
        <>
          <span>{fmt.rate(t.jobs)} a min</span>
          <span>{t.pay === null ? 'no job yet' : fmt.dollars(t.pay)}</span>
          <span>{t.jobMinutes === null ? '?' : `${Math.max(1, Math.round(t.jobMinutes * 60))}s`}</span>
          <span class={`lap-tone ${state.tone}`}>{state.text}</span>
        </>
      ) : (
        <span class="lap-wide">{t.reached ? noneNow(t.id) : `from Level ${t.level}`}</span>
      )}
    </>
  );
}

export function TypeChoice({ m, chosen }: { m: MarketSnap; chosen: ClientType }): JSX.Element {
  const running = runningNow(m);
  return (
    <div>
      <h3>1. Which clients do you want more of?</h3>
      <div class="lap-types lap-head" aria-hidden="true">
        <span>Client</span>
        <span>You get</span>
        <span>Pay a job</span>
        <span>Machine time</span>
        <span>Time for more?</span>
      </div>
      <Choices
        label="Type of client"
        class="rows"
        value={chosen}
        onPick={(t) => {
          laptopType.value = t;
        }}
        choices={m.types.map((t) => ({
          value: t.id,
          off: !t.reached,
          body: <TypeCells t={t} runs={running.some((c) => c.type === t.id)} />,
        }))}
      />
    </div>
  );
}
