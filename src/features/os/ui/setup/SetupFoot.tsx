// The foot of the "Set up" sheet (SetupSheet.tsx).
import type { JSX } from 'preact';
import { setUp } from '@/app/commands';
import { lastError } from '@/app/store';
import { fmtMoney } from '@/core/ui/logic';
import type { Snapshot } from '@/worker/protocol';
import * as model from './setupModel';
import { closeSetup } from './setupOpen';
import type { Choice, Setup } from './setupTypes';

/** What the restart does, and the presses. */
export function SetupFoot({ s, x, c }: { s: Snapshot; x: Setup; c: Choice }): JSX.Element {
  const plan = model.planOf(s, x, c),
    ready = model.canDo(s, x, c),
    poor = !s.sandbox && x.price > s.money,
    go = (now: boolean) => () => {
      lastError.value = null;
      setUp(model.askFor(x, c, now));
      closeSetup();
    };
  return (
    <div class="su-plan">
      <p class="su-head">
        {plan.head}
        {plan.ticks !== null && <b>about {plan.ticks} s</b>}
      </p>
      <ol>
        {plan.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {plan.work && (
        <p class="su-work">
          <i class="k-led warn" />
          <span>
            <b>{plan.work.head}</b> {plan.work.text}
          </span>
        </p>
      )}
      <div class="su-acts">
        <button type="button" class="k-btn primary" data-cue="ui_confirm" disabled={!ready} onClick={go(false)}>
          {plan.press}
          {x.price > 0 && ` · ${s.sandbox ? 'free' : fmtMoney(x.price)}`}
        </button>
        {plan.hurry !== null && (
          <button type="button" class="k-btn" data-cue="ui_confirm" disabled={!ready} onClick={go(true)}>
            {plan.hurry}
          </button>
        )}
      </div>
      <p class="su-fine">
        {poor ? `You need ${fmtMoney(x.price - s.money)} more.` : plan.cost} It waits in Parts if you close this.
      </p>
    </div>
  );
}
