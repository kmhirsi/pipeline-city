// One more machine like the one in view (GAME.md "A copy of a machine"): the price first, then each part and where it comes from, and one button that buys and builds it.
import type { JSX } from 'preact';
import { copyMachine } from '@/app/commands';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { copyOpen } from '@/core/ui/state';
import { PartArt } from '../shop/PartArt';
import { copyPlan, copyTitle, fromWhere, inOrder } from './copyView';
import { PowerShort } from './PowerShort';
import { SmallWindow } from './SmallWindow';

type Plan = NonNullable<typeof copyPlan.value>;

const close = (): void => {
  copyOpen.value = false;
};

function Price({ plan: { base, offer, lines, back, total, why } }: { plan: Plan }): JSX.Element {
  const parts = lines.reduce((sum, l) => sum + l.price, 0);
  return (
    <div class="cw-price">
      <div>
        <b>{fmtMoney(total)}</b>
        {offer && (
          <p>
            {/* (a PC comes from its parts alone, a server from the shop's bare one) */}
            {offer.kind === 'pc' ? 'Delivery' : offer.name} {fmtMoney(base)}, {offer.kind === 'pc' ? '' : 'more '}parts{' '}
            {fmtMoney(parts)}
            {back.value > 0 && <>, less {fmtMoney(back.value)} for the kit parts that it does not need</>}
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
        Buy, build and start it
      </button>
      {why === null ? (
        <PowerShort id="copy" />
      ) : (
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
  const plan = copyOpen.value ? copyPlan.value : null;
  return (
    plan && (
      <SmallWindow
        icon="copy"
        title={copyTitle.value}
        sub="The same parts, cables and OS. It goes to a free place and starts."
        close={close}
      >
        <Price plan={plan} />
        <Lines plan={plan} />
      </SmallWindow>
    )
  );
}
