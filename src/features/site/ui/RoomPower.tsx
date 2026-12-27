// Room power: the breaker panel of the room as a window. The circuits with what is on them, the air, and the bill in one line (SITE.md "The panel").
// It opens from the Machine drawer's Power tab, from the read-out in the top bar when there is trouble, and from the breaker panel in the room.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { siteView } from '@/app/siteView';
import { snapshot } from '@/app/store';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { PanelHead } from '@/core/ui/kit/Panel';
import { roomPowerOpen } from '@/core/ui/state';
import { AirCard } from './AirCard';
import { CircuitCard } from './CircuitCard';
import { fmtWatts } from './roomPowerModel';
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

/** The bill in one line: the Machine drawer has all of it. */
function BillLine(): JSX.Element | null {
  const s = snapshot.value;
  const bill = s?.bill;
  if (!s || !bill) {
    return null;
  }
  const next = bill.nextTick === null ? '' : `, and the bill comes in ${fmtTicks(bill.nextTick - s.baseTick)}`;
  return (
    <p class="rp-bill">
      <span>Power bill</span>
      <b class={bill.unpaid > 0 ? 'bad' : ''}>{fmtMoney(bill.unpaid > 0 ? bill.unpaid : bill.accruedCost)}</b>
      <span>{bill.unpaid > 0 ? 'not paid yet' : `since the last one${next}`}</span>
    </p>
  );
}

function Page({ site }: { site: Site }): JSX.Element {
  return (
    <div class="k-win-body rp-body">
      <div class="rp-col">
        {site.power.circuits.map((c) => (
          <CircuitCard key={c.id} c={c} cut={site.power.cut} />
        ))}
      </div>
      <div class="rp-col">
        <AirCard climate={site.climate} wall={site.power.circuits.some((c) => c.id === 'rack' && c.owned)} />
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
