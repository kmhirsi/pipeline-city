// What is around a screen of the laptop: the bar at the top, the three apps at the side and the hint of a screen.

import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import type { BusinessSnap } from '../sim/snapTypes';
import { APP_NAMES, HINTS } from './facts';
import * as fmt from './format';
import * as laptop from './laptopState';
import type { LaptopApp } from './laptopState';
import { Glyph } from './parts';

export function TopBar({ s, b, app }: { s: Snapshot; b: BusinessSnap; app: LaptopApp }): JSX.Element {
  const { profit } = b.accounts;
  return (
    <header class="lap-top">
      <h2>{APP_NAMES[app]}</h2>
      {app !== 'accounts' && (
        <span class="lap-profit">
          Profit a minute <b class={(profit ?? 0) < 0 ? 'bad' : ''}>{profit === null ? '…' : fmt.dollars(profit)}</b>
        </span>
      )}
      <span>
        Cash <b>{s.sandbox ? '∞' : fmt.dollars(s.money)}</b>
      </span>
      <button
        type="button"
        class="lap-close"
        data-cue="ui_panel_close"
        aria-label="Close the laptop"
        title="Close (Esc)"
        onClick={laptop.closeLaptop}
      >
        <kbd class="k-kbd" aria-hidden="true">
          Esc
        </kbd>
        <Glyph name="close" />
      </button>
    </header>
  );
}

export function Apps({ app }: { app: LaptopApp }): JSX.Element {
  return (
    <nav class="lap-dock" aria-label="Apps of the laptop">
      {laptop.APPS.map((a, i) => {
        const ready = laptop.appReady(a);
        return (
          <button
            type="button"
            key={a}
            data-cue="ui_tab_switch"
            aria-current={a === app ? 'page' : undefined}
            aria-keyshortcuts={String(i + 1)}
            title={ready ? `${APP_NAMES[a]} (${i + 1})` : `${APP_NAMES[a]} opens at Level ${laptop.APP_LEVEL[a]}`}
            disabled={!ready}
            onClick={() => {
              laptop.showApp(a);
            }}
          >
            <Glyph name={ready ? a : 'lock'} size={24} />
            {APP_NAMES[a]}
            {!ready && <small>Level {laptop.APP_LEVEL[a]}</small>}
          </button>
        );
      })}
    </nav>
  );
}

/** One sentence the first time a screen is seen, put away for good. */
export function Hint({ app }: { app: LaptopApp }): JSX.Element | null {
  return laptop.hintsSeen.value.includes(app) ? null : (
    <div class="lap-hint">
      <span>{HINTS[app]}</span>
      <button
        type="button"
        class="k-link"
        data-cue="ui_click"
        onClick={() => {
          laptop.dismissHint(app);
        }}
      >
        Got it
      </button>
    </div>
  );
}
