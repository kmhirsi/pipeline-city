// The switch of a rack on the Servers page: how full its uplink is, and what makes the uplink faster.

import type { JSX } from 'preact';
import { buyUplink } from '@/app/commands';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import type { Snapshot } from '@/worker/protocol';
import * as fmt from '../format';
import { Bar } from '../parts';
import { CardHead, Sell } from './GearCard';
import * as model from './serversModel';

const PARTS = {
  cable: {
    name: 'Second cable',
    text: 'Two cables work as one uplink, twice as fast. It takes one more jack of the router.',
  },
  modules: { name: '10 Gbit/s modules', text: 'The uplink moves to the fast cages of the switch.' },
} as const;
type Part = keyof typeof PARTS;

const hasPart = (sw: rackNet.SnapSwitch, part: Part): boolean => (part === 'cable' ? sw.links === 2 : sw.fast);

function Upgrade({ sw, part, s }: { sw: rackNet.SnapSwitch; part: Part; s: Snapshot }): JSX.Element {
  const { name, text } = PARTS[part],
    { price, block } = sw.offers[part],
    has = hasPart(sw, part);
  return (
    <li>
      <b>{name}</b>
      <small>{block === null || has ? text : `${block.charAt(0).toUpperCase()}${block.slice(1)}.`}</small>
      {has ? (
        <span class="ok">Fitted</span>
      ) : (
        <button
          type="button"
          class="k-btn"
          data-cue="ui_click"
          disabled={block !== null || s.money < price}
          onClick={() => {
            buyUplink(sw.id, part);
          }}
        >
          {price === 0 ? 'Fit' : fmt.dollars(price)}
        </button>
      )}
    </li>
  );
}

function waiting({ full, held, queueMB, above }: rackNet.SnapSwitch): { tone: string; text: string } {
  if (!full) {
    return {
      tone: '',
      text:
        above === null
          ? 'All the traffic of its machines goes through this cable to the router.'
          : 'The router has no free jack, so this cable goes to another switch, and both share the cable of that one.',
    };
  }
  return held > 0
    ? {
        tone: 'warn',
        text: `Full: ${held} ${held === 1 ? 'client waits' : 'clients wait'} for ${fmt.megabytes(queueMB)}.`,
      }
    : { tone: 'warn', text: 'Full most of the time: clients wait for it.' };
}

/** The uplink has no plug to pull: the switch keeps it as long as it is in the rack. */
const FixedUplink = (): JSX.Element => (
  <ul class="sv-up">
    <li>
      <b>Uplink cable</b>
      <small>It stays in: the machines of the switch have no other way to the clients.</small>
      <button type="button" class="k-btn" data-cue="ui_click" disabled>
        Unplug
      </button>
    </li>
  </ul>
);

export function SwitchCard({ g, sw, s }: { g: model.GearView; sw: rackNet.SnapSwitch; s: Snapshot }): JSX.Element {
  const note = waiting(sw),
    up = sw.ports.filter((p) => p.up).length,
    extras = (['cable', 'modules'] as const).reduce((n, p) => n + (hasPart(sw, p) ? sw.offers[p].price : 0), 0);
  return (
    <>
      <CardHead g={g} />
      <section>
        <h3>
          Uplink <small>{sw.links === 0 ? 'no jack of the router is free' : model.mbit(sw.mbps)}</small>
        </h3>
        <ul class="lap-bars">
          <li>
            <span>To the servers</span>
            <Bar part={sw.down} />
            <b>{fmt.percent(sw.down)}</b>
          </li>
          <li>
            <span>To the clients</span>
            <Bar part={sw.up} />
            <b>{fmt.percent(sw.up)}</b>
          </li>
        </ul>
        <p class={`lap-sub ${note.tone}`}>{note.text}</p>
        {sw.links > 0 && <FixedUplink />}
      </section>
      <section>
        <h3>A faster uplink</h3>
        <ul class="sv-up">
          <Upgrade sw={sw} part="cable" s={s} />
          <Upgrade sw={sw} part="modules" s={s} />
        </ul>
      </section>
      <p class="lap-sub">
        {up} of {sw.ports.length} ports in use: the uplink, and two for each server. One is for its clients, one for its
        controller. A PC with no jack at the router takes one.
      </p>
      <Sell g={g} s={s} extras={extras} />
    </>
  );
}
