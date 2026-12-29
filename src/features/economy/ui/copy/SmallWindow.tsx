// A small window over the room with a question of the player's: a copy of a machine, a sale of one. Esc, its cross and a click beside it close it.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { PanelHead } from '@/core/ui/kit/Panel';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window
import './copy.css';

interface Props {
  icon: Parameters<typeof PanelHead>[0]['icon'];
  title: string;
  sub: string;
  close: () => void;
  /** Room for two columns. */
  wide?: boolean;
  children: ComponentChildren;
}

export function SmallWindow({ icon, title, sub, close, wide = false, children }: Props): JSX.Element {
  useEffect(() => {
    const onEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        close();
      }
    };
    globalThis.addEventListener('keydown', onEscape);
    return () => {
      globalThis.removeEventListener('keydown', onEscape);
    };
  }, [close]);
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
        class={`card copy-win k-win k-plate lit ${wide ? 'wide' : ''}`}
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <PanelHead icon={icon} title={title} sub={sub} closeLabel="Close" onClose={close} />
        <div class="k-win-body cw-body">{children}</div>
      </div>
    </div>
  );
}
