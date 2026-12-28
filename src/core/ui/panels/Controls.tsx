import type { VNode } from 'preact';
import { useEffect } from 'preact/hooks';
import { focusedElement } from '../focused';
import { Icon } from '../kit/Icons';
import { PanelHead } from '../kit/Panel';
import { closeControls, controlsOpen } from '../state';

// The controls reference: the game's mouse moves, finger moves and keys in one place (the menu's Help, and the ? key). The studio screens print a key bar under their
// stage; the game view has none, so a player finds the keys here. Keep it in step with `core/render/three/pad.ts` (the pointers of every stage), `board3d.ts` (`onKey`) and
// `Hud.tsx` (Space, Esc, ?). One centre window: the head, two columns of lists, Done. Styles: shell.css (Controls).

type Row = readonly [keys: readonly string[], does: string];

// oxlint-disable-next-line react/only-export-components -- the screen's test reads the lists from this module
export const MOUSE: readonly Row[] = [
  [['Drag'], 'Pan the view'],
  [['Right-drag'], 'Look round, or turn round the machine'],
  [['Scroll'], 'Zoom in or out at the pointer'],
  [['Double-click'], 'Fly to a part, or back to the room'],
  [['Click'], 'Pick a part and open its card'],
  [['Click, then drag'], 'Take a part or a plug out'],
  [['Drag a part'], 'From the shelf onto the board to fit it'],
];

// The fingers do the same on every stage (the game, Build my PC, the Gallery): the page itself never zooms or scrolls.
// oxlint-disable-next-line react/only-export-components -- the screen's test reads the lists from this module
export const TOUCH: readonly Row[] = [
  [['1 finger'], 'Pan the view'],
  [['Pinch'], 'Zoom in or out between the fingers'],
  [['2 fingers'], 'Swipe together or twist to turn the view'],
  [['Double-tap'], 'Fly to a part, or back to the room'],
  [['Tap'], 'Pick a part and open its card'],
  [['Hold, drag'], 'Lift a part, from the shelf or the board'],
];

// oxlint-disable-next-line react/only-export-components -- the screen's test reads the lists from this module
export const KEYS: readonly Row[] = [
  [['Arrows'], 'Walk (Shift: faster)'],
  [['W A S D'], 'Walk, with the right button held (Q, E: down, up)'],
  [['Space'], 'Pause or resume'],
  [['1 to 6'], 'Parts, Shop, Jobs, Machine, Almanac, Laptop'],
  [['F'], 'Zoom to the processor'],
  [['G'], 'Zoom to the graphics card'],
  [['B'], 'Zoom to the board'],
  [['R', 'Home'], 'Back to the whole room'],
  [['K'], 'Go to the server rack, then its rear'],
  [['O'], 'Open or close the side panel'],
  [['M'], 'Show your next machine (Shift: the one before)'],
  [['T'], 'Go to the machine that needs you, or the slowest'],
  [['P'], 'Power overlay'],
  [['A'], 'Airflow overlay'],
  [['N'], 'Network overlay'],
  [['E'], 'Performance overlay'],
  [['S'], 'Status overlay'],
  [['Esc'], 'Close what is open, or open the menu'],
  [['?'], 'This list'],
];

type IconId = Parameters<typeof Icon>[0]['name'];

/** A list: a small caps name with its icon, then one row per move, "what it does ..... key cap". */
function Section({ name, icon, rows }: { name: string; icon: IconId; rows: readonly Row[] }) {
  return (
    <section class="kc-sec" aria-label={name}>
      <h3 class="kc-name">
        <Icon name={icon} size={13} />
        {name}
      </h3>
      <ul class="kc-list">
        {rows.map(([keys, does]) => (
          <li class="kc-row" key={does}>
            <span class="kc-does">{does}</span>
            <span class="kc-keys">
              {keys.map((k, i) => (
                <span class="kc-key" key={k}>
                  {i > 0 && <i>or</i>}
                  <kbd class="k-kbd">{k}</kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** While open: Esc closes the list, and closing it gives the focus back. */
function useEscClose(open: boolean) {
  useEffect(() => (open ? listenEscape() : undefined), [open]);
}

const onEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeControls();
  }
};

/** Returns the clean-up: it stops listening and gives the focus back. */
function listenEscape(): () => void {
  const before = focusedElement();
  globalThis.window.addEventListener('keydown', onEscape);
  return () => {
    globalThis.window.removeEventListener('keydown', onEscape);
    if (before && document.contains(before)) {
      before.focus();
    }
  };
}

export function Controls(): VNode | null {
  const open = controlsOpen.value;
  useEscClose(open);
  if (!open) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the backdrop closes; Esc is the keyboard way
    <div
      class="modal-back ctl-back kc-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeControls();
        }
      }}
    >
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state */}
      <div class="ctl kc-win k-plate lit" role="dialog" aria-modal="true" aria-label="Controls">
        <PanelHead
          icon="help"
          title="Controls"
          sub="The mouse, the fingers and the keys of the game."
          closeLabel="Close controls"
          onClose={closeControls}
        />
        <div class="kc-body">
          <div class="kc-col">
            <Section name="Mouse" icon="focus" rows={MOUSE} />
            <Section name="Touch" icon="screen" rows={TOUCH} />
          </div>
          <div class="kc-col">
            <Section name="Keys" icon="grid" rows={KEYS} />
          </div>
        </div>
        <footer class="k-foot kc-foot">
          <button
            type="button"
            class="k-btn primary kc-done"
            data-cue="ui_back"
            autofocus
            // oxlint-disable-next-line typescript/no-confusing-void-expression -- a source test reads this handler text
            onClick={() => closeControls()}
          >
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
