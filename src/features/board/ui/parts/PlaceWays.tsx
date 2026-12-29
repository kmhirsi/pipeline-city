// The other presses of an open row of the Parts tab: switch a server off for it, take the part out, show it, its place in the Shop.
import type { JSX } from 'preact';
import { selected } from '@/app/hover';
import { powerButton, takeOut, uninstall } from '@/app/store';
import { openShopAt } from '@/core/ui/state';
import { goesLive } from '@/features/economy/ui/shop/pickerBase';
import { flyGently } from '@/features/tutorial/ui/stepMoves';
import type { Snapshot } from '@/worker/game/types';
import type { Offers } from './partsOffers';
import type { PlaceRow } from './partsRows';

/** A server that runs does not take this part: the press that switches it off. */
export function OffFirst({ offers }: { offers: Offers }): JSX.Element | null {
  return offers.offFirst && offers.better.length + offers.rest.length > 0 ? (
    <p class="mp-say">
      A server that runs takes only drives, fans and supplies.{' '}
      <button
        type="button"
        class="k-link"
        data-cue="ui_confirm"
        onClick={() => {
          powerButton();
        }}
      >
        Switch it off
      </button>
    </p>
  ) : null;
}

/** Takes the part out, into Parts. A part of a server that comes out while it runs does so. */
function TakeOut({ s, row, stays }: { s: Snapshot; row: PlaceRow; stays: string | null }): JSX.Element | null {
  const { dev } = row;
  if (!dev) {
    return null;
  }
  const live = goesLive(s, dev.spec),
    off = s.powered && !live,
    gone = dev.burnt || dev.worn !== undefined,
    verb = gone ? 'scrap it' : 'take it out';
  return (
    <button
      type="button"
      class="k-link"
      data-cue="ui_confirm"
      disabled={stays !== null}
      title={stays ?? (off ? 'It goes off now: a job at work starts over' : undefined)}
      onClick={() => {
        if (live) {
          uninstall(dev.id);
        } else {
          takeOut(row.id);
        }
      }}
    >
      {off ? `Switch off and ${verb}` : `${verb.charAt(0).toUpperCase()}${verb.slice(1)}`}
    </button>
  );
}

export function PlaceWays({ s, row, offers }: { s: Snapshot; row: PlaceRow; offers: Offers }): JSX.Element {
  return (
    <div class="mp-ways">
      <TakeOut s={s} row={row} stays={offers.stays} />
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        onClick={() => {
          selected.value = row.id;
          flyGently(row.id);
        }}
      >
        Show it in the machine
      </button>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        onClick={() => {
          openShopAt(row.spec ?? offers.better[0]?.spec ?? row.kind);
        }}
      >
        Open the Shop
      </button>
    </div>
  );
}
