// A server beside the first PC, for the tests (not a test file).

import type { FleetOptions } from './fleet.testkit';
import { Game } from './game';
import { netRig } from './testkit';

/** What a server needs to serve: one processor, two supplies, all five fans. */
export const SERVER_PARTS = [
  'cpus1',
  'heats1',
  'psus1',
  'psus1',
  'ram3',
  'ram3',
  'ssd1',
  'os3',
  ...Array.from({ length: 5 }, () => 'fan80s'),
];

const must = (r: { ok: boolean; reason?: string }, what: string): void => {
  if (!r.ok) {
    throw new Error(`${what}: ${r.reason ?? ''}`);
  }
};

/** Puts a part on the shelf and into this machine. */
export function fit(g: Game, spec: string): void {
  const id = `inv${g.nextInvId++}`;
  g.inventory.push({ id, spec });
  must(g.install(id), `install ${spec}`);
}

/** Fits these parts, plugs every cable and switches it on. */
export function fitServer(g: Game, parts: readonly string[] = SERVER_PARTS): void {
  for (const spec of parts) {
    fit(g, spec);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  must(g.connectCable('lan'), 'lan');
  must(g.powerButton(), 'power');
}

export const ticks = (g: Game, n: number): void => {
  for (let i = 0; i < n; i++) {
    g.advanceBaseTick();
  }
};

/** A bare server in the business of a PC on the network. `chassis`: 4 the short one, 5 the deep one. */
export function bareServer(chassis = 4, opts: FleetOptions = {}): Game {
  const first = netRig('ssd1', opts);
  return Game.join(first.biz, { id: 2, kind: 'server', name: 'Server 1', chassis });
}

/** A server that runs with its kit and has its link. */
export function serverRig(chassis = 4, opts: FleetOptions = {}): Game {
  const g = bareServer(chassis, opts);
  fitServer(g);
  for (let i = 0; i < 4000 && !g.linkUsable; i++) {
    g.advanceBaseTick();
  }
  must({ ok: g.linkUsable, reason: String(g.link.reason) }, 'link');
  return g;
}
