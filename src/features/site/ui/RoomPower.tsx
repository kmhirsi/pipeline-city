/* oxlint-disable import/max-dependencies -- the window joins its cards, each in its own module */
// Room power: the breaker panel of the room as a window. The circuits with what is on them, the air, and the bill in one line (SITE.md "The panel").
// It opens from the Machine drawer's Power tab, from the read-out in the top bar when there is trouble, and from the breaker panel in the room.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { siteView } from '@/app/siteView';
import { PanelHead } from '@/core/ui/kit/Panel';
import { roomPowerOpen } from '@/core/ui/state';
import { AirCard } from './AirCard';
import { BatteryCard } from './BatteryCard';
import { BillLine } from './BillLine';
import { CircuitCard } from './CircuitCard';
import { GoalCard } from './GoalCard';
import { fmtWatts } from './roomWords';
// oxlint-disable-next-line import/no-unassigned-import -- the notices of the room run from the start of the game
import './roomAlerts';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window, and of its short form in the Machine drawer
import './roomPower.css';

type Site = NonNullable<typeof siteView.value>;

const close = (): void => {
  roomPowerOpen.value = false;
};

const onEscape = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    close();
  }
};

function listenEscape(): () => void {
  globalThis.addEventListener('keydown', onEscape);
  return () => {
    globalThis.removeEventListener('keydown', onEscape);
  };
}

function Page({ site }: { site: Site }): JSX.Element {
  const { circuits, batteries, cut } = site.power;
  return (
    <div class="k-win-body rp-body">
      <div class="rp-col">
        {circuits
          .filter((c) => c.owned)
          .map((c) => (
            <CircuitCard key={c.id} c={c} cut={cut} />
          ))}
        {batteries.map((b) => (
          <BatteryCard key={b.rack} b={b} />
        ))}
      </div>
      <div class="rp-col">
        <GoalCard power={site.power} />
        <AirCard climate={site.climate} wall={circuits.some((c) => c.id === 'rack' && c.owned)} />
        {circuits
          .filter((c) => !c.owned)
          .map((c) => (
            <CircuitCard key={c.id} c={c} cut={cut} />
          ))}
        <BillLine />
      </div>
    </div>
  );
}

const total = (site: Site): string =>
  `The wall gives ${fmtWatts(site.power.circuits.reduce((sum, c) => sum + c.watts, 0))} now`;

export function RoomPower(): JSX.Element | null {
  const site = siteView.value;
  const open = roomPowerOpen.value && site !== null;
  useEffect(() => (open ? listenEscape() : undefined), [open]);
  if (!open) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the backdrop closes; Esc is the keyboard way
    <div
      class="modal-back k-win-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          close();
        }
      }}
    >
      <div
        tabIndex={-1}
        class="card room-power k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label="Room power"
      >
        <PanelHead icon="bolt" title="Room power" sub={total(site)} closeLabel="Close room power" onClose={close} />
        <Page site={site} />
      </div>
    </div>
  );
}
