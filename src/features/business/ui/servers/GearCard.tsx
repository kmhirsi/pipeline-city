// A piece of gear on the Servers page: its name and place, what it does, and the way to sell it.

import type { JSX } from 'preact';
import { rackRemove } from '@/app/commands';
import { SELL_RATE } from '@/features/economy/sim/economyCatalog';
import { GEAR } from '@/worker/game/site/racks';
import type { Snapshot } from '@/worker/protocol';
import * as fmt from '../format';
import { Glyph } from '../parts';
import { BatteryFacts } from './Leads';
import * as model from './serversModel';
import { letGo } from './serversState';

export function CardHead({ g }: { g: model.GearView }): JSX.Element {
  return (
    <header class="sv-card">
      <div>
        <h3>{g.name}</h3>
        <button type="button" class="k-link" data-cue="ui_click" title="Back to all servers" onClick={letGo}>
          <Glyph name="close" size={14} />
        </button>
      </div>
      <p>
        {g.word !== '' && (
          <span class={`sv-word ${g.tone}`}>
            <i class={`sv-dot ${g.tone}`} aria-hidden="true" />
            {g.word}
          </span>
        )}
        <small>{model.placeText(g)}</small>
      </p>
    </header>
  );
}

/** `extras`: the price of what was bought for it later. */
export function Sell({ g, s, extras = 0 }: { g: model.GearView; s: Snapshot; extras?: number }): JSX.Element {
  const price = s.sandbox ? 0 : Math.floor((GEAR[g.kind].price + extras) * SELL_RATE);
  return (
    <button
      type="button"
      class="k-btn sv-sell"
      data-cue="ui_click"
      onClick={() => {
        rackRemove(g.id);
        letGo();
      }}
    >
      {s.sandbox ? 'Take it out' : `Sell for ${fmt.dollars(price)}`}
    </button>
  );
}

const DOES: Readonly<Record<keyof typeof GEAR, string>> = {
  server: '',
  switch: 'A spare. The first switch of a rack has all the cables.',
  patch: 'The cables of the servers end here, in good order. It has no part in the traffic.',
  battery: 'It holds the servers up for some minutes when the wall has no power.',
  blank: 'A plate over an empty unit. The warm air from behind does not come back to the front.',
};

export function GearCard({ g, s }: { g: model.GearView; s: Snapshot }): JSX.Element {
  return (
    <>
      <CardHead g={g} />
      <p>{DOES[g.kind]}</p>
      {g.kind === 'battery' && <BatteryFacts s={s} rack={g.rack} />}
      <Sell g={g} s={s} />
    </>
  );
}
