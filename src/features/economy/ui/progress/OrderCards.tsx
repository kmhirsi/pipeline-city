// The client orders in the Contracts section of the job log (docs/MID_GAME.md): the two on offer, the one that runs, and the last that ended.
import type { JSX } from 'preact';
import { acceptOrder, stopOrder } from '@/app/store';
import type { Snapshot } from '@/worker/game/types';
import { Icon } from '@/core/ui/kit/Icons';
import type { OrderOfferSnap, OrderSnap, OrdersSnap } from '../../sim/orders/snapTypes';
// oxlint-disable-next-line import/no-unassigned-import -- the toasts of the orders run from the start of the game
import './orderToasts';
import * as orderui from './orderui';

function Head({ v }: { v: orderui.OrderView }) {
  return (
    <header>
      <b>{v.title}</b> <span class="mute">{v.client}</span>
      <span class="jl-tag k-compute" title={v.tag.hint}>
        {v.tag.label}
      </span>
    </header>
  );
}

function Facts({ v }: { v: orderui.OrderView }) {
  return (
    <ul class="jc-facts">
      {v.facts.map((f) => (
        <li key={f.icon} class={f.risk ? 'jc-risk' : ''} title={f.title}>
          <Icon name={f.icon} size={11} /> {f.text}
        </li>
      ))}
    </ul>
  );
}

function Offer({ o, s, busy }: { o: OrderOfferSnap; s: Snapshot; busy: boolean }) {
  const v = orderui.orderOfferView(o, s);
  return (
    <article class="jc-card">
      <Head v={v} />
      <Facts v={v} />
      {v.why !== null && (
        <p class="jc-why">
          <Icon name="lock" size={11} /> {v.why}
        </p>
      )}
      <footer>
        <button
          type="button"
          class="primary"
          disabled={busy || v.why !== null}
          title={busy ? 'One order at a time' : 'The client starts to send jobs, beside your other clients'}
          onClick={() => acceptOrder(o.id)}
        >
          Accept
        </button>
        <span class="mute jc-exp">{v.expires}</span>
      </footer>
    </article>
  );
}

function Active({ o, s }: { o: OrderSnap; s: Snapshot }) {
  const v = orderui.orderView(o, s);
  return (
    <article class="jc-card jc-live">
      <Head v={v} />
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the span and its styles stay */}
      <span class="jl-bar" role="img" aria-label={`${v.count} jobs done`}>
        <i class="jl-run" style={{ width: `${v.progress * 100}%` }} />
      </span>
      <Facts v={v} />
      <footer>
        <b>{v.count}</b>
        <button
          type="button"
          class="jc-exp"
          title="Give the order back: no bonus, no penalty"
          onClick={() => stopOrder()}
        >
          Stop
        </button>
      </footer>
    </article>
  );
}

export function OrderCards({ orders, s }: { orders: OrdersSnap; s: Snapshot }): JSX.Element {
  return (
    <>
      {orders.active && <Active o={orders.active} s={s} />}
      {orders.offers.map((o) => (
        <Offer key={o.id} o={o} s={s} busy={orders.active !== null} />
      ))}
    </>
  );
}

export function EndedOrders({ ended }: { ended: OrdersSnap['ended'] }): JSX.Element {
  return (
    <ul class="jc-done" aria-label="Orders that ended">
      {ended.map((e) => {
        const v = orderui.endedView(e);
        return (
          <li key={e.id}>
            <span class={`jl-tag k-${v.tone}`}>{v.label}</span> <b>{v.title}</b> <span class="mute">{v.detail}</span>{' '}
            {v.pay !== null && <span class="jl-pay">{v.pay}</span>}
          </li>
        );
      })}
    </ul>
  );
}
