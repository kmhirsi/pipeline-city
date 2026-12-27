// One server on the Servers page, as its management controller tells it, with the buttons that work from far away.

import type { ComponentChildren, JSX } from 'preact';
import { remote } from '@/app/commands';
import { focusMachine } from '@/app/machinesView';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import * as fmt from '../format';
import { closeLaptop } from '../laptopState';
import { Bar } from '../parts';
import { CardHead } from './GearCard';
import * as model from './serversModel';

const KIND_NAME = { cpu: 'Processor', ram: 'Memory', card: 'Cards', drive: 'Drives' } as const;

/** The scale of the bars of heat, C. */
const COLD = 20;

function Temps({ x }: { x: rackNet.SnapSensors }): JSX.Element {
  return (
    <section>
      <h3>
        Temperature <small>air in front {Math.round(x.inletC)}°</small>
      </h3>
      <ul class="lap-bars">
        {(['cpu', 'ram', 'card', 'drive'] as const).map((kind) => {
          const t = model.hottest(x.temps, kind);
          return t ? (
            <li key={kind} title={`${t.name}: it slows down from ${t.limitC}°`}>
              <span>{KIND_NAME[kind]}</span>
              <Bar part={(t.tempC - COLD) / (t.limitC - COLD)} />
              <b class={t.tempC >= t.limitC ? 'bad' : ''}>{Math.round(t.tempC)}°</b>
            </li>
          ) : null;
        })}
      </ul>
    </section>
  );
}

function Fact({
  name,
  tone = '',
  children,
}: {
  name: string;
  tone?: string;
  children: ComponentChildren;
}): JSX.Element {
  return (
    <li>
      <span>{name}</span>
      <b class={tone}>{children}</b>
    </li>
  );
}

function fanText({ good, dead, bays, speed }: rackNet.SnapSensors['fans']): string {
  if (dead > 0) {
    return `${dead} dead, ${good} at ${fmt.percent(speed)}`;
  }
  return speed > 0 ? `${good} of ${bays} at ${fmt.percent(speed)}` : `${good} of ${bays}, still`;
}

function supplyFact(p: rackNet.SnapSensors['supplies'][number]): { tone: string; text: string } {
  if (!p.ok) {
    return { tone: 'bad', text: 'dead' };
  }
  return p.cord
    ? { tone: '', text: `${Math.round(p.loadW)} of ${p.watts} W` }
    : { tone: 'warn', text: 'no power at its cord' };
}

function driveText(x: rackNet.SnapSensors): { tone: string; text: string } {
  const bad = x.drives.filter((d) => d.state !== 'good');
  return bad.length === 0
    ? { tone: '', text: `${x.drives.length} of ${x.driveBays} bays, all good` }
    : { tone: 'warn', text: `${bad.length} of ${x.drives.length}: ${bad[0]?.state ?? ''}` };
}

function Parts({ x }: { x: rackNet.SnapSensors }): JSX.Element {
  const drives = driveText(x);
  return (
    <section>
      <h3>Parts</h3>
      <ul class="sv-facts">
        <Fact name="Fans" tone={x.fans.dead > 0 || x.fans.good < x.fans.bays ? 'warn' : ''}>
          {fanText(x.fans)}
        </Fact>
        {x.supplies.map((p, i) => {
          const { tone, text } = supplyFact(p);
          return (
            <Fact key={p.slot} name={`Supply ${i + 1}`} tone={tone}>
              {text}
            </Fact>
          );
        })}
        {x.supplies.length === 1 && (
          <Fact name="Supply 2" tone="warn">
            empty bay
          </Fact>
        )}
        <Fact name="Drives" tone={drives.tone}>
          {drives.text}
        </Fact>
      </ul>
    </section>
  );
}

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

export function ServerCard({ g, view }: { g: model.GearView; view: model.ServerView }): JSX.Element {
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
      {c.sensors && <Temps x={c.sensors} />}
      {c.sensors && <Parts x={c.sensors} />}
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
