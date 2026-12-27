// The right side of the Servers page while nothing is picked: every server in a line, and the network that they share.

import type { JSX } from 'preact';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import { openPorts } from '@/features/network/ui/portTableState';
import { rackName } from '@/worker/game/site/racks';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import * as fmt from '../format';
import { closeLaptop } from '../laptopState';
import { Bar } from '../parts';
import * as model from './serversModel';
import { take } from './serversState';

function ServerLine({ g }: { g: model.GearView }): JSX.Element | null {
  if (!g.server) {
    return null;
  }
  const { m, c } = g.server,
    cpu = c.sensors && model.hottest(c.sensors.temps, 'cpu');
  return (
    <li>
      <button
        type="button"
        data-cue="ui_click"
        onClick={() => {
          take({ id: g.id });
        }}
      >
        <i class={`sv-dot ${g.tone}`} aria-hidden="true" />
        <b>{g.name}</b>
        <small>{c.lost === null ? g.word : 'No answer'}</small>
        <span>{cpu ? `${Math.round(cpu.tempC)}°` : '-'}</span>
        <span>{c.sensors ? `${Math.round(m.wallW)} W` : '-'}</span>
        <span>{fmt.dollars(m.incomePerMinute)}</span>
      </button>
    </li>
  );
}

function Uplink({ sw }: { sw: rackNet.SnapSwitch }): JSX.Element {
  const most = Math.max(sw.down, sw.up);
  return (
    <li>
      <span>Uplink, {rackName(sw.rack)}</span>
      <Bar part={most} />
      <b class={sw.full ? 'warn' : ''}>{sw.full ? 'Full' : fmt.percent(most)}</b>
    </li>
  );
}

function Network({ net }: { net: rackNet.SnapRackNet }): JSX.Element {
  const { router, switches } = net;
  return (
    <section>
      <h3>Network</h3>
      <ul class="lap-bars">
        {switches.map((sw) => (
          <Uplink key={sw.id} sw={sw} />
        ))}
        <li>
          <span>Router jacks</span>
          <Bar part={router.ports === 0 ? 0 : router.used / router.ports} kind="mute" />
          <b>
            {router.used} of {router.ports}
          </b>
        </li>
      </ul>
      {switches.length === 0 && (
        <p class="lap-sub">No switch: each server takes a jack of the router, and one more for its controller.</p>
      )}
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        onClick={() => {
          closeLaptop();
          openPorts();
        }}
      >
        Choose which machine gets which clients
      </button>
    </section>
  );
}

export function AllServers({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  const servers = model
    .rackViews(s, machines)
    .flatMap((v) => v.gear.toSorted((a, b) => b.unit - a.unit))
    .filter((g) => g.server);
  return (
    <>
      <section>
        <h3>
          Servers <small>{servers.length}</small>
        </h3>
        <div class="sv-head" aria-hidden="true">
          <span>CPU</span>
          <span>Power</span>
          <span>A minute</span>
        </div>
        <ul class="sv-list">
          {servers.map((g) => (
            <ServerLine key={g.id} g={g} />
          ))}
        </ul>
        {servers.length === 0 && <p class="lap-none">No server yet. The shop has them.</p>}
      </section>
      {s.rackNet && <Network net={s.rackNet} />}
    </>
  );
}
