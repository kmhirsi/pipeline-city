// The laptop on the desk: which screen it shows, how it opens and shuts, and the hints the player has put away. The desk's 3D laptop and the
// dock's button both call `openLaptop`.

import { batch, signal } from '@preact/signals';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { laptopOpen } from '@/core/ui/state';
import { readStore, writeStore } from '@/core/ui/viewerStore';
import { UNLOCK } from '../sim/config';
import type { ClientType } from '../sim/types';
import type { Snapshot } from '@/worker/protocol';
import type { Fleet } from './tiles';

export const APPS = ['marketing', 'market', 'accounts', 'servers'] as const;
export type LaptopApp = (typeof APPS)[number];

/** The level that opens each screen (the sandbox has them all). */
export const APP_LEVEL: Readonly<Record<LaptopApp, number>> = {
  marketing: UNLOCK.marketing,
  market: UNLOCK.marketing,
  accounts: UNLOCK.accounts,
  servers: UNLOCK.servers,
};

export const laptopApp = signal<LaptopApp>('accounts');
/** The type of client that the marketing and market screens are about. */
export const laptopType = signal<ClientType>('everyday');
/** The size of campaign that the marketing screen shows: the middle one at first. */
export const laptopBudget = signal(1);

/** The page of the servers comes with the first rack: on the level that sells it, or with a rack in the room. */
const serversReady = (s: Snapshot | null): boolean =>
  s !== null && (s.site.racks.length > 0 || s.sandbox || s.level.level >= UNLOCK.servers);

/** Whether a screen is open to the player now. */
export function appReady(app: LaptopApp): boolean {
  const business = snapshot.value?.business;
  if (app === 'servers') {
    return Boolean(business) && serversReady(snapshot.value);
  }
  return app === 'accounts' ? Boolean(business) : Boolean(business?.market);
}

/** The servers for the tile on the desk's laptop; null: their page is not open yet. */
export function fleetNow(): Fleet | null {
  const servers = machinesView.value.machines.filter((m) => m.kind === 'server');
  return appReady('servers') ? { all: servers.length, on: servers.filter((m) => m.powered).length } : null;
}

/** Opens the laptop, on a screen if one is named. Returns false while the player's level has none of its screens yet. */
export function openLaptop(app?: LaptopApp): boolean {
  if (!appReady('accounts')) {
    return false;
  }
  batch(() => {
    const wanted = app ?? laptopApp.peek();
    laptopApp.value = appReady(wanted) ? wanted : 'accounts';
    laptopOpen.value = true;
  });
  return true;
}

export const closeLaptop = (): void => {
  laptopOpen.value = false;
};

export const toggleLaptop = (): void => {
  if (laptopOpen.peek()) {
    closeLaptop();
  } else {
    openLaptop();
  }
};

/** Shows a screen of the open laptop, if the player has it. */
export function showApp(app: LaptopApp): void {
  if (appReady(app)) {
    laptopApp.value = app;
  }
}

// ---- the first-time hints: one for each screen, put away for good ----

const HINTS_KEY = 'pipeline-city:laptop-hints';
const read = (): readonly string[] => (readStore(HINTS_KEY) ?? '').split(',').filter((x) => x !== '');
export const hintsSeen = signal<readonly string[]>(read());

export function dismissHint(app: LaptopApp): void {
  hintsSeen.value = [...new Set([...hintsSeen.peek(), app])];
  writeStore(HINTS_KEY, hintsSeen.peek().join(','));
}
