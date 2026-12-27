// The lights of a server and what they say (docs/render/rack.md "The lights"): on each drive one for its power and one for its work, one on each supply, the ring
// of the power button, the light that finds the server, its health; under the lid one on each fan.
import type { Group, Object3D } from 'three';
import { CADDY_LAMP } from './caddy';
import { BUTTONS, HEALTH } from './front';
import { Lamps } from './lamps';
import { EARS } from './plan';
import { COUNTS } from './poses';
import type { ServerState } from './state';
import { SUPPLY_LAMP } from './supplytail';

/** How long a drive's light holds a state, and half the beat of a light that calls for a person (seconds). */
const BEAT = 0.13,
  CALL = 0.5;

/** Does the drive `k` show work in this beat: more often the more it works, in no order the eye finds. */
const works = (beat: number, k: number, work: number): boolean =>
  work > 0.01 && ((beat * 31 + k * 17 + ((beat * beat) % 11) + ((beat * k) % 7)) % 12) / 12 < 0.12 + 0.7 * work;

/** The ring of the power button. */
const RING = { off: 'off', standby: 'wait', on: 'ok' } as const;

/** A light that is on or off. */
const calls = <T extends string>(colour: T, on: boolean): T | 'off' => (on ? colour : 'off');

/** The light of a part that can wear out: green, amber while it dies, red and blinking when it is dead. `on`: it has power. */
function careLight(p: { failed?: boolean; worn?: boolean }, on: boolean, call: boolean): 'ok' | 'wait' | 'bad' | 'off' {
  if (p.failed === true) {
    return calls('bad', call);
  }
  return calls(p.worn === true ? 'wait' : 'ok', on);
}

/** What the lights hang on: the front that stands still, and for each drive and supply the group its light moves with. */
interface Hosts {
  root: Group;
  front: Group;
  bays: readonly Group[];
  tails: readonly Group[];
}

export class ServerLights {
  private readonly lamps: Lamps;
  private readonly drive: [power: number, work: number][];
  private readonly supply: number[];
  private readonly fans: number[] = [];
  private readonly power: number;
  private readonly find: number;
  private readonly health: number;
  /** The bays with no drive: their lights stay out. */
  bare: ReadonlySet<number> = new Set();

  constructor({ root, front, bays, tails }: Hosts) {
    const lamps = new Lamps(root, 2 * COUNTS.caddy + COUNTS.psu + COUNTS.fan + 3),
      { x, y, w, h, z } = CADDY_LAMP,
      ring = ({ x: bx, y: by, r }: (typeof BUTTONS)['power' | 'find']): number =>
        lamps.add({ on: front, at: [bx, by, EARS.t + 0.5], size: [2 * r + 2.4, 2 * r + 2.4] });
    this.lamps = lamps;
    this.drive = bays.map((on) => [
      lamps.add({ on, at: [-x, y, z], size: [w, h] }),
      lamps.add({ on, at: [x, y, z], size: [w, h] }),
    ]);
    this.supply = tails.map((on) => {
      const l = SUPPLY_LAMP;
      return lamps.add({ on, at: [l.x, l.y, l.z - 0.4], size: [2 * l.r, 2 * l.r] });
    });
    this.power = ring(BUTTONS.power);
    this.find = ring(BUTTONS.find);
    this.health = lamps.add({ on: front, at: [HEALTH.x, HEALTH.y, EARS.t], size: [3.2, 3.2] });
    lamps.follow();
  }

  /** The one draw of them all: it changes by itself, so it stays out of the stand-ins. */
  get mesh(): Lamps['mesh'] {
    return this.lamps.mesh;
  }

  /** The lights of a drive, a supply or a fan hang on another model now. */
  host(kind: 'drive' | 'supply' | 'fan', k: number, on: Object3D): void {
    const lights = { drive: this.drive[k] ?? [], supply: [this.supply[k] ?? -1], fan: [this.fans[k] ?? -1] }[kind];
    for (const i of lights) {
      this.lamps.move(i, on);
    }
  }

  /** The fans are built: a lamp on each, at the part given. */
  fansAt(lamps: readonly Object3D[]): void {
    if (this.fans.length === 0) {
      this.fans.push(...lamps.map((on) => this.lamps.add({ on, at: [0, 0, 0], size: [3.6, 3.6] })));
    }
    for (const [k, on] of lamps.entries()) {
      this.host('fan', k, on);
    }
  }

  follow(): void {
    this.lamps.follow();
  }

  /** The state at the time `t` (seconds). */
  set(s: ServerState, t: number): void {
    const on = s.power === 'on',
      live = s.power !== 'off',
      call = Math.floor(t / CALL) % 2 === 0;
    this.drives(s, Math.floor(t / BEAT));
    for (const [k, i] of this.supply.entries()) {
      const p = s.supplies[k] ?? { live: false, failed: false };
      this.lamps.set(i, careLight(p, p.live, call), on || p.failed ? 1 : 0.5);
    }
    for (const [k, i] of this.fans.entries()) {
      const p: { failed: boolean; worn?: boolean } = s.fans[k] ?? { failed: false };
      this.lamps.set(i, careLight(p, on, live && call), p.failed || p.worn === true ? 1 : 0.45);
    }
    this.lamps.set(this.power, RING[s.power], on ? 0.8 : 0.5);
    this.lamps.set(this.find, calls('find', call && s.find && live));
    this.lamps.set(this.health, live ? (s.fault && calls('wait', call)) || 'ok' : 'off');
  }

  private drives(s: ServerState, beat: number): void {
    for (const [k, [power, work]] of this.drive.entries()) {
      const { failed = false, work: load = 0 } = s.drives[k] ?? {},
        on = s.power === 'on' && !this.bare.has(k),
        well = s.drives[k]?.worn === true ? 'wait' : 'ok';
      this.lamps.set(power, on ? (failed && 'bad') || well : 'off');
      this.lamps.set(work, calls('work', on && !failed && works(beat, k, load)));
    }
  }
}
