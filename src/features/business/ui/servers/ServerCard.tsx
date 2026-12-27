// One server on the Servers page, as its management controller tells it, with the buttons that work from far away.

import type { JSX } from 'preact';
import { remote } from '@/app/commands';
import { focusMachine } from '@/app/machinesView';
import * as fmt from '../format';
import { closeLaptop } from '../laptopState';
import type { Snapshot } from '@/worker/protocol';
import { CardHead } from './GearCard';
import { ServerLeads } from './Leads';
import { Failing, Parts, Temps } from './Sensors';
import type * as model from './serversModel';

function Buttons({ view: { m, c } }: { view: model.ServerView }): JSX.Element {
  const off = c.lost !== null;
  return (
    <div class="sv-do">
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        disabled={off}
        onClick={() => {
          remote(m.powered ? 'off' : 'on', m.id);
        }}
      >
        {m.powered ? 'Turn off' : 'Turn on'}
      </button>
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        disabled={off || !m.powered}
        onClick={() => {
          remote('restart', m.id);
        }}
      >
        Restart
      </button>
      <button
        type="button"
        class="k-btn sv-light"
        data-cue="ui_click"
        disabled={off}
        aria-pressed={c.light}
        title="A blue light on its front shows which server it is"
        onClick={() => {
          remote('light', m.id);
        }}
      >
        Light
      </button>
    </div>
  );
}

export function ServerCard({ s, g, view }: { s: Snapshot; g: model.GearView; view: model.ServerView }): JSX.Element {
  const { m, c } = view;
  return (
    <>
      <CardHead g={g} />
      <Buttons view={view} />
      {c.lost !== null && (
        <p class="sv-lost">Its controller does not answer: {c.lost}. You have to go to the server.</p>
      )}
      <div class="lap-figs">
        <div>
          <div class="lap-big">{c.sensors ? `${Math.round(m.wallW)} W` : '-'}</div>
          <div class="lap-sub">from the wall</div>
        </div>
        <div>
          <div class="lap-big">{fmt.short(m.incomePerMinute)}</div>
          <div class="lap-sub">last minute</div>
        </div>
        <div>
          <div class="lap-big">{fmt.percent(m.load)}</div>
          <div class="lap-sub">cores busy</div>
        </div>
      </div>
      <p
        class="lap-sub"
        title="Each type of client that it takes comes more often: as one PC for each two cores, as four at the most. It needs OS 3 or later. For Compute it is always one PC, because one of these jobs takes the whole server."
      >
        Brings as many clients as {c.brings === 1 ? 'one PC' : `${c.brings} PCs`}
      </p>
      {c.sensors && <Failing x={c.sensors} />}
      {c.sensors && <Temps x={c.sensors} />}
      {c.sensors && <Parts x={c.sensors} />}
      <ServerLeads s={s} machine={m.id} />
      <button
        type="button"
        class="k-link sv-go"
        data-cue="ui_click"
        onClick={() => {
          focusMachine(m.id);
          closeLaptop();
        }}
      >
        Go to {m.name}
      </button>
    </>
  );
}
