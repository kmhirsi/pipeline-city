// One more machine like the one in view (GAME.md "A copy of a machine"): the price first, then each part and where it comes from, and one button that buys and builds it.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { copyMachine } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import { PanelHead } from '@/core/ui/kit/Panel';
import { fmtMoney } from '@/core/ui/logic';
import { copyOpen } from '@/core/ui/state';
import { PartArt } from '../shop/PartArt';
import { copyPlan, copyTitle, fromWhere, inOrder } from './copyView';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window
import './copy.css';

type Plan = NonNullable<typeof copyPlan.value>;

const close = (): void => {
  copyOpen.value = false;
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

function Price({ plan: { offer, total, why } }: { plan: Plan }): JSX.Element {
  const parts = total - (offer?.price ?? 0);
  return (
    <div class="cw-price">
      <div>
        <b>{fmtMoney(total)}</b>
        {offer && (
          <p>
            {offer.name} {fmtMoney(offer.price)}, more parts {fmtMoney(parts)}
          </p>
        )}
      </div>
      <button
        type="button"
        class="k-btn primary"
        data-cue="ui_click"
        disabled={why !== null}
        onClick={() => {
          copyMachine();
          close();
        }}
      >
        Buy and build it
      </button>
      {why !== null && (
        <p class="cw-why">
          <Icon name="lock" size={14} /> Not now: {why}.
        </p>
      )}
    </div>
  );
}

const Lines = ({ plan }: { plan: Plan }): JSX.Element => (
  <ul class="cw-lines">
    {inOrder(plan.lines).map((l) => (
      <li key={l.spec} class={l.locked === null ? '' : 'locked'}>
        <PartArt id={l.spec} size={46} />
        <span class="cw-name">
          {l.name}
          {l.count > 1 && <i> x{l.count}</i>}
        </span>
        <span class="cw-from">{fromWhere(l)}</span>
        <b>{l.price > 0 ? fmtMoney(l.price) : ''}</b>
      </li>
    ))}
  </ul>
);

export function CopyWindow(): JSX.Element | null {
  // (the plan is worked out while the window is open, not with each snapshot)
  const plan = copyOpen.value ? copyPlan.value : null,
    open = plan !== null;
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
        class="card copy-win k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label={copyTitle.value}
      >
        <PanelHead
          icon="copy"
          title={copyTitle.value}
          sub="The same parts in the same places, with its cables and its OS. It comes switched off."
          closeLabel="Close"
          onClose={close}
        />
        <div class="k-win-body cw-body">
          <Price plan={plan} />
          <Lines plan={plan} />
        </div>
      </div>
    </div>
  );
}
