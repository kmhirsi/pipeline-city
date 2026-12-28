// The left side of the Servers page: the racks with the shelf of new gear, or what to do before the first rack.

import type { JSX } from 'preact';
import { openShop } from '@/core/ui/panelState';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { closeLaptop } from '../laptopState';
import { GearShelf } from './GearShelf';
import { RackPicture } from './RackPicture';

export function NoRack(): JSX.Element {
  return (
    <section class="sv-none">
      <h3>Servers stand in a rack</h3>
      <p>
        The first half rack comes with a switch, a patch panel and a server. Put it in the room: then this page shows
        it.
      </p>
      <button
        type="button"
        class="k-btn"
        data-cue="ui_click"
        onClick={() => {
          closeLaptop();
          openShop();
        }}
      >
        Open the shop
      </button>
    </section>
  );
}

export function ServersRoom({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  return (
    <div class="sv-room">
      <RackPicture s={s} machines={machines} />
      <GearShelf s={s} machines={machines} />
    </div>
  );
}
