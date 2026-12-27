// The Stats tab's read-outs (top left): cash, reputation, power and the machine's state. Each is an icon, a small label and a value.

import type { JSX } from 'preact';
import { machinesView, nameInView, several } from '../../app/machinesView';
import type { snapshot } from '../../app/store';
import { lit } from './hudLit';
import { Icon } from './kit/Icons';
import { billChip, fmtMoney, fmtNum, isOsActivity, reputationChip, statusChip } from './logic';
import { PayPop } from './PayPop';
import { machineTab, toggleBill, toggleStats } from './state';

type Snap = NonNullable<typeof snapshot.value>;

/** The money. Its value stands alone in its box: the tutorial and the tests read it there. */
export function Cash({ s }: { s: Snap }): JSX.Element {
  return (
    <div class="hs hs-cash">
      <span class="hs-col">
        <span class="hs-lab">Cash</span>
        <span
          class={`hs-val big money ${lit('money')}`}
          data-hud="money"
          title="Money. Finish client keys to earn more."
        >
          {s.sandbox ? '∞' : fmtMoney(s.money)}
        </span>
      </span>
      {!s.sandbox && <PayPop s={s} />}
    </div>
  );
}

/** The reputation. When it is low it takes a colour and says why ("too slow: fewer clients"), in the simulation's own reason. */
export function Reputation({ s }: { s: Snap }): JSX.Element {
  const c = reputationChip(s);
  return (
    <div class={`hs ${lit('reputation')}`} data-hud="reputation" title={c.title}>
      <Icon name="star" size={17} class="hs-ico gold" />
      <span class="hs-col">
        <span class="hs-lab">Reputation</span>
        <span class={`hs-val ${c.level}`}>
          {c.value}
          {c.why !== '' && (
            <span class="rep-why">
              <span>{c.why}:</span>
              <span>fewer clients</span>
            </span>
          )}
        </span>
      </span>
    </div>
  );
}

/** What the wall gives now: to the machine, or to all of them, as the bill is for all. */
const wall = (s: Snap): { label: string; watts: number; title: string } => {
  const { machines } = machinesView.value;
  return several.value
    ? {
        label: `Power, ${machines.length} ${machines.every((m) => m.kind === 'pc') ? 'PCs' : 'machines'}`,
        watts: machines.reduce((sum, m) => sum + m.wallW, 0),
        title: `Power: what your machines draw from the wall (${machines.map((m) => `${m.name} ${fmtNum(m.wallW, 0)} W`).join(', ')}), and the bill for all of them. Click for the details of ${nameInView.value}.`,
      }
    : {
        label: 'Power',
        watts: s.energy.wallW,
        title: 'Power: what the machine draws from the wall, and the bill. Click for the details.',
      };
};

/** What the wall gives now, and the bill that runs up. A click opens the Machine drawer on its Power tab. */
export function PowerStat({ s }: { s: Snap }): JSX.Element {
  const c = billChip(s),
    { label, watts, title } = wall(s);
  let note = '';
  if (c && s.bill) {
    note = c.level === 'idle' ? `$${s.bill.accruedCost} bill` : c.text;
  }
  return (
    <button
      type="button"
      class={`hs hs-btn ${lit('bill')}`}
      data-cue="ui_click"
      data-hud="bill"
      aria-pressed={machineTab.value === 'power'}
      title={title}
      onClick={toggleBill}
    >
      <Icon name="bolt" size={17} class="hs-ico" />
      <span class="hs-col">
        <span class="hs-lab">{label}</span>
        <span class="hs-val">
          {fmtNum(watts, 0)}
          <small>W</small>
          {note !== '' && <small class={`hs-note ${c?.level ?? ''}`}>{note}</small>}
        </span>
      </span>
    </button>
  );
}

/** The machine's phase: Off, POST, Waiting for key, Loading, Running, Writing, Remove key, Error + reason. A click opens the Machine drawer. */
export function MachineStat({ s }: { s: Snap }): JSX.Element {
  const c = statusChip(s),
    name = several.value ? nameInView.value : 'Machine';
  // The lamp pulses while the OS is doing work; `.paused` on the root stops it when the game is paused.
  return (
    <button
      type="button"
      class="hs hs-btn hs-machine"
      data-cue="ui_click"
      aria-label={`${name} ${c.text}`}
      aria-pressed={machineTab.value === 'overview'}
      title={c.title}
      onClick={toggleStats}
    >
      <i class={`k-led ${c.level} ${isOsActivity(s.phase) ? 'live sim-anim' : ''}`} aria-hidden="true" />
      <span class="hs-col">
        <span class="hs-lab">{name}</span>
        <span
          class={`hs-val ${c.level}`}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the span is the value the stylesheet shapes; the role makes it the live region
          role="status"
        >
          {c.text}
        </span>
      </span>
    </button>
  );
}
