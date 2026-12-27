// The laptop on the desk, as a panel over the room: its frame with the screen of the app that is open.

// oxlint-disable-next-line import/no-unassigned-import -- the styles of the laptop
import './laptop.css';
import type { JSX } from 'preact';
import { laptopOpen } from '@/core/ui/state';
import type { Snapshot } from '@/worker/game/game';
import { APP_NAMES } from './facts';
import { Apps, TopBar } from './LaptopFrame';
import { useLaptopKeys } from './laptopKeys';
import { LaptopScreen } from './LaptopScreen';
import * as laptop from './laptopState';
import { ServersPage } from './servers/ServersPage';

export function Laptop({ s }: { s: Snapshot }): JSX.Element | null {
  const open = laptopOpen.value && Boolean(s.business);
  const box = useLaptopKeys(open);
  const b = s.business;
  if (!open || !b) {
    return null;
  }
  const app = laptop.appReady(laptop.laptopApp.value) ? laptop.laptopApp.value : 'accounts';
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a mouse shortcut only; Escape and the close button give the keyboard the same move
    <div
      class="modal-back k-win-back lap-back"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          laptop.closeLaptop();
        }
      }}
    >
      <div
        ref={box}
        class="lap"
        data-cue="ui_panel_open"
        tabIndex={-1}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
        role="dialog"
        aria-modal="true"
        aria-label={`Laptop: ${APP_NAMES[app]}`}
      >
        <div class="lap-screen">
          <TopBar s={s} b={b} app={app} />
          <Apps app={app} />
          {app === 'servers' ? <ServersPage /> : <LaptopScreen b={b} app={app} />}
        </div>
      </div>
    </div>
  );
}
