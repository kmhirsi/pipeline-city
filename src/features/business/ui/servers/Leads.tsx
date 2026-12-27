// The power leads on the Servers page: where each supply of a server is plugged in, and the battery supply of a rack.

import type { JSX } from 'preact';
import { setBatteryCircuit, setFeed } from '@/app/commands';
import { fmtTicks } from '@/core/ui/logic';
import { isCircuit, isOutlet, nameOfOutlet } from '@/features/site/sim/circuits';
import type { Outlet } from '@/features/site/sim/types';
import { batteryState } from '@/features/site/ui/batteryModel';
import type { Snapshot } from '@/worker/protocol';
import * as fmt from '../format';
import * as model from './leadsModel';
import type * as servers from './serversModel';

interface LeadProps {
  name: string;
  outlet: Outlet;
  outlets: readonly Outlet[];
  move: (to: Outlet) => void;
}

/** One lead, with a choice where there is one. */
function LeadRow({ name, outlet, outlets, move }: LeadProps): JSX.Element {
  return (
    <li>
      <span>{name}</span>
      {outlets.length > 1 ? (
        <select
          aria-label={`${name} is plugged into`}
          data-cue="ui_click"
          value={outlet}
          onChange={(e) => {
            const to = e.currentTarget.value;
            if (isOutlet(to)) {
              move(to);
            }
          }}
        >
          {outlets.map((o) => (
            <option key={o} value={o}>
              {nameOfOutlet(o)}
            </option>
          ))}
        </select>
      ) : (
        <b>{nameOfOutlet(outlet)}</b>
      )}
    </li>
  );
}

export function ServerLeads({ s, machine }: { s: Snapshot; machine: number }): JSX.Element | null {
  const leads = model.leadsOf(s, machine);
  return leads.length === 0 ? null : (
    <section>
      <h3>Power leads</h3>
      <ul class="sv-facts">
        {leads.map(({ supply, outlet, outlets }) => (
          <LeadRow
            key={supply}
            name={`Supply ${supply + 1}`}
            outlet={outlet}
            outlets={outlets}
            move={(to) => {
              setFeed(machine, supply, to);
            }}
          />
        ))}
      </ul>
      <p class="lap-sub">{model.leadsNote(leads)}</p>
    </section>
  );
}

/** The battery supply of the rack that this gear stands in. */
export function BatteryFacts({ s, rack }: { s: Snapshot; rack: servers.Place['rack'] }): JSX.Element | null {
  const b = model.batteryIn(s, rack);
  if (!b) {
    return null;
  }
  const { word, say, tone } = batteryState(b);
  return (
    <section>
      <h3>
        Cells <small class={tone}>{word}</small>
      </h3>
      <ul class="sv-facts">
        <li>
          <span>Full</span>
          <b>{fmt.percent(b.charge)}</b>
        </li>
        <li>
          <span>On it</span>
          <b>
            {Math.round(b.watts)} of {b.maxW} W
          </b>
        </li>
        {b.leftIn !== null && (
          <li>
            <span>Carries it for</span>
            <b>{fmtTicks(b.leftIn)}</b>
          </li>
        )}
        <LeadRow
          name="Plugged into"
          outlet={b.circuit}
          outlets={b.circuits}
          move={(to) => {
            if (isCircuit(to)) {
              setBatteryCircuit(rack, to);
            }
          }}
        />
      </ul>
      <p class="lap-sub">{say}</p>
    </section>
  );
}
