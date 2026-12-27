// What the management controller of a server reads, on the Servers page: temperatures, fans, supplies and drives.

import type { ComponentChildren, JSX } from 'preact';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import * as fmt from '../format';
import { Bar } from '../parts';
import * as model from './serversModel';

const KIND_NAME = { cpu: 'Processor', ram: 'Memory', card: 'Cards', drive: 'Drives' } as const;

/** The scale of the bars of heat, C. */
const COLD = 20;

export function Temps({ x }: { x: rackNet.SnapSensors }): JSX.Element {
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

const SET_FACT = {
  ok: { tone: '', text: 'protected' },
  degraded: { tone: 'warn', text: 'no protection' },
  rebuilding: { tone: '', text: 'rebuilds' },
  failed: { tone: 'bad', text: 'failed' },
} as const;

/** The parts that die soon, each with its sign: the player can change them before. */
export function Failing({ x }: { x: rackNet.SnapSensors }): JSX.Element | null {
  return x.failing.length === 0 ? null : (
    <section class="sv-failing">
      <h3>Change soon</h3>
      <ul>
        {x.failing.map(({ place, sign }) => (
          <li key={place}>
            <b>{place}</b>: {sign}.
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Parts({ x }: { x: rackNet.SnapSensors }): JSX.Element {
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
        {x.sets.map(({ name, state }) => (
          <Fact key={name} name={name} tone={SET_FACT[state].tone}>
            {SET_FACT[state].text}
          </Fact>
        ))}
      </ul>
    </section>
  );
}
