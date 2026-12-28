// The shared panel frame of the game shell (styles in shell.css): a head with an icon, a title, a sub line and the close button, and a row of tabs.
// A drawer, the shelf and a centre window all use it, so every panel opens, reads and closes the same way.
import type { ComponentChildren, JSX } from 'preact';
import { Icon } from './Icons';
import { focusPanel } from './panelFocus';

type IconId = Parameters<typeof Icon>[0]['name'];

interface HeadProps {
  icon: IconId;
  title: ComponentChildren;
  /** One quiet line under the title: what the panel holds now. */
  sub?: ComponentChildren;
  /** The accessible name of the close button, e.g. "Close shop". */
  closeLabel: string;
  onClose: () => void;
  /** Controls between the title and the close button (a state chip, a filter). */
  children?: ComponentChildren;
}

/** The head of a panel. Esc closes the panel too: the cap on the close button says so. */
export function PanelHead({ icon, title, sub, closeLabel, onClose, children }: HeadProps): JSX.Element {
  return (
    <header ref={focusPanel} class="k-head">
      <span class="k-head-ico" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <div class="k-head-text">
        <h2 class="k-title">{title}</h2>
        {sub !== undefined && sub !== null && sub !== '' && <p class="k-sub">{sub}</p>}
      </div>
      {children}
      <button
        type="button"
        class="k-close close"
        data-cue="ui_panel_close"
        aria-label={closeLabel}
        title="Close (Esc)"
        onClick={onClose}
      >
        <kbd class="k-kbd" aria-hidden="true">
          Esc
        </kbd>
        <Icon name="close" size={14} />
      </button>
    </header>
  );
}

export interface PanelTab<T extends string> {
  id: T;
  label: string;
  icon?: IconId;
  title?: string;
}

interface TabsProps<T extends string> {
  /** The accessible name of the row, e.g. "Machine". */
  label: string;
  tabs: readonly PanelTab<T>[];
  value: T;
  onPick: (id: T) => void;
}

/** A row of tabs under a panel's head: the chosen one is ink with a lit underline. */
export function PanelTabs<T extends string>({ label, tabs, value, onPick }: TabsProps<T>): JSX.Element {
  return (
    <div class="k-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          type="button"
          role="tab"
          key={t.id}
          class={t.id === value ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-selected={t.id === value}
          title={t.title}
          onClick={() => {
            onPick(t.id);
          }}
        >
          {t.icon !== undefined && <Icon name={t.icon} size={14} />}
          {t.label}
        </button>
      ))}
    </div>
  );
}
