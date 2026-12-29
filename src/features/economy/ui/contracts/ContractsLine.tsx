// The line in the page of the jobs now that leads to the Contracts page.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/protocol';
import { openContracts, rowsNow, summaryOf } from './contractsState';
import { countOf } from './facts';
import { openOffers } from './openOffers';
// oxlint-disable-next-line import/no-unassigned-import -- the toasts of the orders and the contracts run from the start of the game
import '../progress/orderToasts';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the page and of this line
import './contracts.css';

/** Nothing while there is neither a contract nor an offer. */
export function ContractsLine({ s }: { s: Snapshot }): JSX.Element | null {
  const rows = rowsNow.value,
    offers = openOffers(s).length;
  return rows.length === 0 && offers === 0 ? null : (
    <p class="cx-line">
      <span>
        {summaryOf(rows)}
        {offers > 0 && `. ${countOf(offers, 'offer')} open`}
      </span>
      <button type="button" class="k-link" data-cue="ui_tab_switch" onClick={openContracts}>
        Open contracts
      </button>
    </p>
  );
}
