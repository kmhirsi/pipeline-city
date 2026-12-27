// The four tiles on the home screen of the desk's 3D laptop (`room/render/three/laptop/screen.ts`): one figure each, and what it counts.

import { UNLOCK } from '../sim/config';
import type { AccountsSnap, BusinessSnap, MarketSnap } from '../sim/snapTypes';
import { APP_NAMES } from './facts';
import * as fmt from './format';

export interface HomeTile {
  app: keyof typeof APP_NAMES;
  name: string;
  figure: string;
  line: string;
  /** The player's level has this screen. */
  open: boolean;
}

type Told = Pick<HomeTile, 'figure' | 'line'>;

function marketing(m: MarketSnap): Told {
  const running = m.campaigns.filter((c) => !c.over);
  const cost = running.reduce((n, c) => n + c.budget, 0);
  return running.length === 0
    ? { figure: 'None', line: 'no campaign runs' }
    : { figure: `${fmt.short(cost)} a min`, line: running.length === 1 ? 'for 1 campaign' : 'for 2 campaigns' };
}

function market(m: MarketSnap): Told {
  const here = m.types.filter((t) => t.here);
  const town = here.reduce((n, t) => n + t.town, 0);
  const yours = here.reduce((n, t) => n + t.requests, 0);
  return { figure: fmt.percent(town > 0 ? yours / town : 0), line: "of the town's requests" };
}

const accounts = (a: AccountsSnap): Told =>
  a.profit === null
    ? { figure: 'Soon', line: 'after the first minute' }
    : { figure: `${fmt.shortGain(a.profit)} a min`, line: 'profit' };

/** How many servers the player has, and how many of them run. */
export interface Fleet {
  all: number;
  on: number;
}
const servers = ({ all, on }: Fleet): Told =>
  all === 0
    ? { figure: 'None', line: 'no server yet' }
    : { figure: `${on} on`, line: `of ${all} server${all === 1 ? '' : 's'}` };

const locked = (level: number): Told => ({ figure: `Level ${level}`, line: 'opens this screen' });

const tile = (app: HomeTile['app'], told: Told | null, level: number): HomeTile => ({
  app,
  name: APP_NAMES[app],
  open: told !== null,
  ...(told ?? locked(level)),
});

/** What the laptop's home screen tells now. */
export function homeTiles(b: BusinessSnap | null | undefined, fleet: Fleet | null = null): HomeTile[] {
  const m = b?.market ?? null;
  return [
    tile('marketing', m && marketing(m), UNLOCK.marketing),
    tile('market', m && market(m), UNLOCK.marketing),
    tile('accounts', b ? accounts(b.accounts) : null, UNLOCK.accounts),
    tile('servers', fleet && servers(fleet), UNLOCK.servers),
  ];
}
