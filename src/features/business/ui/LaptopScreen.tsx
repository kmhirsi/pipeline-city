// The screen of the laptop's open app: a line of fact, the hint of the first time, and the app.

import type { JSX } from 'preact';
import type { BusinessSnap } from '../sim/snapTypes';
import { Accounts } from './Accounts';
import { factFor } from './facts';
import { Hint } from './LaptopFrame';
import type { LaptopApp } from './laptopState';
import { Market } from './Market';
import { Marketing } from './Marketing';
import { Say } from './parts';

/** The pages that are about the money; `servers/ServersPage.tsx` is the other one. */
type MoneyApp = Exclude<LaptopApp, 'servers'>;

function App({ b, app }: { b: BusinessSnap; app: MoneyApp }): JSX.Element {
  if (app === 'accounts' || !b.market) {
    return <Accounts b={b} />;
  }
  return app === 'market' ? <Market m={b.market} /> : <Marketing b={b} m={b.market} />;
}

export function LaptopScreen({ b, app }: { b: BusinessSnap; app: MoneyApp }): JSX.Element {
  return (
    <main class="lap-app">
      <Say fact={factFor(app, b)} />
      <Hint app={app} />
      <App b={b} app={app} />
    </main>
  );
}
