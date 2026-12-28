// The head of the Parts shelf: which parts it shows, the kinds as tabs, the news of the last deal and the close button.
import type { JSX } from 'preact';
import { nameInView, several } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import * as uiLogic from '@/core/ui/logic';
import { fitTarget, inventoryKind, toggleInventory } from '@/core/ui/state';
import type { Snapshot } from '@/worker/game/game';
import { PartsNews } from './own/CameOut';
import { shelfTab, showTab } from './own/shelfTab';
import type * as tabs from './own/shelfTab';
import { kindIcon, kindLabel } from './shopdata';

function FitChip({ label }: { label: string }): JSX.Element {
  return (
    <span class="inv-fit">
      <span class="chip ok" title={`Only the parts that fit ${label}`}>
        <Icon name="check" size={11} /> Fits {label}
      </span>
      <button
        type="button"
        class="link"
        data-cue="ui_click"
        onClick={() => {
          fitTarget.value = null;
        }}
      >
        Show all
      </button>
    </span>
  );
}

/** So many kinds have room for their names in the head. */
const FEW = 3;

const kindsOf = (parts: readonly { kind: string }[]): string[] => uiLogic.inventoryGroups(parts).map((g) => g.k);

function KindChips({ parts }: { parts: readonly { kind: string }[] }): JSX.Element | null {
  const kind = inventoryKind.value;
  const kinds = kindsOf(parts);
  // (many kinds: their icons alone, and the name of the chosen one, so that no tab is cut)
  const isLong = kinds.length > FEW;
  if (kinds.length <= 1) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <span class="inv-chips" role="group" aria-label="Filter by kind">
      <button
        type="button"
        class={kind === null ? 'on' : ''}
        data-cue="ui_tab_switch"
        aria-pressed={kind === null}
        onClick={() => {
          inventoryKind.value = null;
        }}
      >
        All
      </button>
      {kinds.map((k) => (
        <button
          type="button"
          key={k}
          class={`ic ${kind === k ? 'on' : ''}`}
          data-cue="ui_tab_switch"
          aria-pressed={kind === k}
          aria-label={kindLabel(k)}
          title={kindLabel(k)}
          onClick={() => {
            inventoryKind.value = kind === k ? null : k;
          }}
        >
          <Icon name={kindIcon(k)} size={isLong ? 16 : 12} /> {(!isLong || kind === k) && <span>{kindLabel(k)}</span>}
        </button>
      ))}
    </span>
  );
}

const TABS: readonly [tabs.ShelfTab, string][] = [
  ['spare', 'In Parts'],
  ['fitted', 'Fitted'],
];

/** The parts that wait here, or those in the machine in view. */
function TabSwitch({ counts }: { counts: Record<tabs.ShelfTab, number> }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <span class="k-seg own-tabs" role="group" aria-label="Which parts">
      {TABS.map(([id, word]) => (
        <button
          type="button"
          key={id}
          class={shelfTab.value === id ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-pressed={shelfTab.value === id}
          onClick={() => {
            showTab(id);
          }}
        >
          {word} <em>{counts[id]}</em>
        </button>
      ))}
    </span>
  );
}

interface HeadProps {
  s: Snapshot;
  tab: tabs.ShelfTab;
  /** The parts of each side. */
  parts: Record<tabs.ShelfTab, readonly { kind: string }[]>;
  fitLabel: string | null;
}

/** The one line that tells how the shelf works, while there is room for it. */
function hint({ s, tab, parts }: HeadProps): string {
  const machine = several.value ? nameInView.value : 'the board';
  if (tab === 'spare') {
    return kindsOf(parts.spare).length > FEW ? '' : `Drag a part onto ${machine}`;
  }
  return s.powered ? `Switch ${nameInView.value} off to take a part out` : '';
}

export function ShelfHead(props: HeadProps): JSX.Element {
  const { s, tab, parts, fitLabel } = props;
  return (
    <header class="inv-head k-head">
      <span class="k-head-ico" aria-hidden="true">
        <Icon name="box" size={20} />
      </span>
      <h2 class="k-title inv-title">Parts</h2>
      <TabSwitch counts={{ spare: parts.spare.length, fitted: parts.fitted.length }} />
      {fitLabel === null ? <KindChips parts={parts[tab]} /> : <FitChip label={fitLabel} />}
      <PartsNews s={s} />
      <span class="inv-drag">{hint(props)}</span>
      <button
        type="button"
        class="k-close close"
        data-cue="ui_panel_close"
        aria-label="Close inventory"
        title="Close (1)"
        onClick={toggleInventory}
      >
        <Icon name="close" size={14} />
      </button>
    </header>
  );
}
