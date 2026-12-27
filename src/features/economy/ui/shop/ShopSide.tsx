// The Shop's choice of machine: the parts of a PC, or those of a server.
import type { JSX } from 'preact';
import type { ShopSide } from './picker';

const SIDES: readonly { side: ShopSide; label: string; title: string }[] = [
  { side: 'pc', label: 'PC', title: 'Parts that a PC takes' },
  { side: 'server', label: 'Server', title: 'Parts that a server takes: its own, and those it shares with a PC' },
];

export function ShopSides({ side, pick }: { side: ShopSide; pick: (side: ShopSide) => void }): JSX.Element {
  return (
    <div class="shop-side">
      <span>Parts for a</span>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles */}
      <span class="k-seg" role="group" aria-label="Parts for a PC or for a server">
        {SIDES.map((x) => (
          <button
            type="button"
            key={x.side}
            class={x.side === side ? 'on' : ''}
            data-cue="ui_tab_switch"
            aria-pressed={x.side === side}
            title={x.title}
            onClick={() => {
              pick(x.side);
            }}
          >
            {x.label}
          </button>
        ))}
      </span>
    </div>
  );
}
