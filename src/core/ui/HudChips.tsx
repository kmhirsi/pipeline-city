// The Stats tab's read-outs (top left): cash, reputation, power and the machine's state. Each is an icon, a small label and a value.

import type { JSX } from 'preact';
import { machinesView, nameInView, several } from '../../app/machinesView';
import type { snapshot } from '../../app/store';
import { lit } from './hudLit';
import { Icon } from './kit/Icons';
import { billChip, fmtMoney, fmtNum, isOsActivity, reputationChip, statusChip } from './logic';
import { logOpen } from './panels/logState';
import { PayPop } from './PayPop';
import { machineTab, roomPowerOpen, roomTrouble, toggleBill, toggleStats } from './state';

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

/** The reputation. When it is low it takes a colour and says why ("too slow: fewer clients"), in the simulation's own reason. A click then opens the Jobs window: it says what helps. */
export function Reputation({ s }: { s: Snap }): JSX.Element {
  const c = reputationChip(s);
  const inside = (
    <>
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
    </>
  );
  return c.jobs ? (
    <button
      type="button"
      class={`hs hs-btn ${lit('reputation')}`}
      data-cue="ui_click"
      data-hud="reputation"
      title={c.title}
      onClick={() => {
        logOpen.value = true;
      }}
    >
      {inside}
    </button>
  ) : (
    <div class={`hs ${lit('reputation')}`} data-hud="reputation" title={c.title}>
      {inside}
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

/** The small word beside the watts: a bill that waits, then what is wrong in the room, then the bill that runs up. */
function powerNote(s: Snap): { text: string; level: string } | null {
  const c = billChip(s);
  if (c && s.bill && c.level !== 'idle') {
    return { text: c.text, level: c.level };
  }
  if (roomTrouble.value) {
    return { text: roomTrouble.value.word, level: roomTrouble.value.tone };
  }
  return c && s.bill ? { text: `${fmtMoney(s.bill.accruedCost)} bill`, level: c.level } : null;
}

/** What the wall gives now. A click opens the Machine drawer on its Power tab, or the Room power window when that is where the trouble is. */
export function PowerStat({ s }: { s: Snap }): JSX.Element {
  const note = powerNote(s),
    trouble = roomTrouble.value,
    { label, watts, title } = wall(s);
  return (
    <button
      type="button"
      class={`hs hs-btn ${lit('bill')}`}
      data-cue="ui_click"
      data-hud="bill"
      aria-pressed={machineTab.value === 'power'}
      title={trouble ? `${trouble.word}. ${trouble.say} Click for the circuits of the room.` : title}
      onClick={() => {
        if (trouble) {
          roomPowerOpen.value = !roomPowerOpen.value;
        } else {
          toggleBill();
        }
      }}
    >
      <Icon name="bolt" size={17} class="hs-ico" />
      <span class="hs-col">
        <span class="hs-lab">{label}</span>
        <span class="hs-val">
          {fmtNum(watts, 0)}
          <small>W</small>
          {note && <small class={`hs-note ${note.level}`}>{note.text}</small>}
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
