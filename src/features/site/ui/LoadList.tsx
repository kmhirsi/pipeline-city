// What hangs on a circuit or on a battery supply: each thing with its watts, the hungriest first, the ways its cord can go, and the power button of a machine.
import type { JSX } from 'preact';
import { powerButtonAt, setBatteryCircuit, setFeed } from '@/app/commands';
import { machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { isCircuit, nameOfOutlet } from '../sim/circuits';
import type { SnapLoad } from '../sim/snapTypes';
import type { Outlet } from '../sim/types';
import * as model from './roomPowerModel';
import { Watts } from './Watts';

type Row = ReturnType<typeof model.rowsOf>[number];

const ICON = { machine: 'pc', gear: 'bolt', air: 'fan', battery: 'battery' } as const;

/** Puts the cord of this thing in another outlet. (The air conditioner has its own choice, on its card.) */
function move({ machine, supply, rack, kind }: SnapLoad, to: Outlet): void {
  if (kind === 'machine' && machine !== undefined && supply !== undefined) {
    setFeed(machine, supply, to);
  } else if (kind === 'battery' && rack !== undefined && isCircuit(to)) {
    setBatteryCircuit(rack, to);
  }
}

function MoveButton({ l, to }: { l: SnapLoad; to: Outlet }): JSX.Element {
  const name = nameOfOutlet(to).toLowerCase();
  return (
    <button
      type="button"
      class="k-link"
      data-cue="ui_click"
      title={`Move this cord to the ${name}`}
      onClick={() => {
        move(l, to);
      }}
    >
      to {name}
    </button>
  );
}

function PowerButton({ machine }: { machine: number }): JSX.Element | null {
  const m = machinesView.value.machines.find((x) => x.id === machine);
  if (!m) {
    return null;
  }
  const word = `Switch ${m.name} ${m.powered ? 'off' : 'on'}`;
  return (
    <button
      type="button"
      class={`k-ibtn rp-power ${m.powered ? 'on' : ''}`}
      data-cue="ui_click"
      aria-label={word}
      aria-pressed={m.powered}
      title={word}
      onClick={() => {
        powerButtonAt(machine);
      }}
    >
      <Icon name="power" size={14} />
    </button>
  );
}

function LoadRow({ here, l }: { here: Outlet; l: Row }): JSX.Element {
  const ways = l.kind === 'air' ? [] : model.otherOutlets(here, l);
  return (
    <li class={l.watts > 0 ? '' : 'idle'} title={l.parts}>
      <i class="rp-key" data-kind={l.kind} aria-hidden="true" />
      <Icon name={ICON[l.kind]} size={15} />
      <span class="rp-name">
        {l.name}
        {l.parts !== undefined && <small>{l.parts}</small>}
      </span>
      {ways.map((to) => (
        <MoveButton key={to} l={l} to={to} />
      ))}
      <Watts w={l.watts} />
      {l.machine === undefined ? <span class="rp-power" /> : <PowerButton machine={l.machine} />}
    </li>
  );
}

export function LoadList({ here, loads }: { here: Outlet; loads: readonly SnapLoad[] }): JSX.Element {
  if (loads.length === 0) {
    return <p class="rp-empty">Nothing is on it.</p>;
  }
  return (
    <ul class="rp-loads">
      {model.rowsOf({ loads }).map((l) => (
        <LoadRow key={l.id} here={here} l={l} />
      ))}
    </ul>
  );
}
