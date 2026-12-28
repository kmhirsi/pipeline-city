// Game feature: the management controller of a server (docs/SERVER_RACK.md "The controller"): a small computer on the board with a network jack of its own. It runs on
// the standby power of the supplies, so it answers while the server is off. It reads the sensors, and it works the power button and the light for the laptop.
// `remote` is a `Game` method (see game.ts), re-exported from network.ts.

import { deviceSpec, findDevices, installedSupplies, workingCpus, workingSupplies } from '../../board/sim';
import { serverAir } from '../../board/sim/serverAir';
import * as serverWear from '../../board/sim/serverWear';
import { AMBIENT_C, CASE_TIERS, serverDepth } from '../../board/sim/specs';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { clientShare } from '../../economy/sim/clientShare';
import { cabling, jackFault } from './cabling';
import type * as cablingTypes from './cabling';
import type * as rackNetTypes from './rackNetTypes';

export type RemoteAct = 'on' | 'off' | 'restart' | 'light';

/** A drive this worn needs a new one soon, percent. */
const WORN_PCT = 80;

/** Why the laptop cannot reach the controller of this server, or null. */
function controllerLost(g: Game, jack: cablingTypes.Jack | undefined): string | null {
  if (workingSupplies(g.board, g.fedBays()).length === 0) {
    return 'no supply of the server has power';
  }
  return jack === undefined ? 'it has no network cable' : jackFault(jack);
}

const TEMP_KINDS = {
  cpu: 'cpu',
  ram: 'ram',
  storage: 'drive',
  gpu: 'card',
  npu: 'card',
  tpm: 'card',
  nic: 'card',
} as const;
const isTempKind = (kind: string): kind is keyof typeof TEMP_KINDS => Object.hasOwn(TEMP_KINDS, kind);

function tempsOf(g: Game): rackNetTypes.SnapSensors['temps'] {
  return g.board.devices.flatMap((d) => {
    const { kind, name, thermal } = deviceSpec(d);
    return isTempKind(kind) && d.burnt !== true
      ? [
          {
            id: d.id,
            name,
            kind: TEMP_KINDS[kind],
            tempC: g.thermal.state(d.id)?.tempC ?? AMBIENT_C,
            limitC: thermal.throttleC,
          },
        ]
      : [];
  });
}

export function fansOf(g: Game): rackNetTypes.SnapSensors['fans'] {
  const fans = findDevices(g.board, 'fan'),
    dead = fans.filter((d) => d.burnt === true).length,
    tempOf = (id: string): number => g.thermal.state(id)?.tempC ?? AMBIENT_C,
    cpuW = workingCpus(g.board).reduce((w, d) => w + (g.thermal.state(d.id)?.powerW ?? 0), 0),
    live = g.powered && !g.thermal.power.off;
  return {
    good: fans.length - dead,
    dead,
    bays: CASE_TIERS[g.board.caseTier]?.rack?.bays['fan-bay'] ?? 0,
    speed: serverAir({ board: g.board, live, tempOf, cpuW }).speed,
  };
}

function suppliesOf(g: Game): rackNetTypes.SnapSensors['supplies'] {
  const fed = g.fedBays();
  return installedSupplies(g.board).map(({ dev, spec }) => ({
    slot: dev.slot,
    name: spec.name,
    watts: spec.watts,
    loadW: g.thermal.power.supplies?.find((s) => s.slot === dev.slot)?.loadW ?? 0,
    ok: dev.burnt !== true,
    cord: fed?.has(dev.slot) !== false,
  }));
}

function drivesOf(g: Game): rackNetTypes.SnapSensors['drives'] {
  return findDevices(g.board, 'storage').map((d) => {
    const disk = g.disks.get(d.id),
      wearPct = disk?.wearPct ?? 0;
    let state: rackNetTypes.SnapSensors['drives'][number]['state'] =
      wearPct >= WORN_PCT || serverWear.isWorn(d) ? 'worn' : 'good';
    if (d.burnt === true) {
      state = 'dead';
    } else if (disk?.mount === 'damaged') {
      state = 'damaged';
    }
    return { slot: d.slot, name: deviceSpec(d).name, wearPct, state };
  });
}

function failingOf(g: Game): rackNetTypes.SnapSensors['failing'] {
  return g.board.devices.flatMap((d) => {
    const sign = d.burnt === true ? null : serverWear.signOf(d);
    return sign === null ? [] : [{ place: serverWear.placeName(d.slot), sign }];
  });
}

/** What the laptop's page shows of a server. `jack`: the far end of the controller's cable. */
export function controllerSnap(g: Game, jack: cablingTypes.Jack | undefined): rackNetTypes.SnapController {
  const lost = controllerLost(g, jack),
    inletC = g.inletC();
  return {
    machine: g.id,
    depth: serverDepth(g.board.caseTier),
    bays: findDevices(g.board, 'storage').map((d) => Number(/\d+$/u.exec(d.slot)?.[0] ?? 0)),
    lost,
    light: g.biz.room.lights.has(g.id),
    brings: clientShare(g),
    sensors:
      lost === null
        ? {
            watts: g.wallW,
            inletC,
            temps: tempsOf(g),
            fans: fansOf(g),
            supplies: suppliesOf(g),
            drives: drivesOf(g),
            driveBays: CASE_TIERS[g.board.caseTier]?.rack?.bays['drive-bay'] ?? 0,
            sets: (g.driveSetSnaps().driveSets ?? []).map(({ name, state }) => ({ name, state })),
            failing: failingOf(g),
          }
        : null,
  };
}

/** The laptop asks the controller of this server for something. */
export function remote(this: Game, act: RemoteAct): Result {
  if (this.kind !== 'server') {
    return { ok: false, reason: `${this.name} has no management controller` };
  }
  const { lights } = this.biz.room,
    lost = controllerLost(this, cabling(this.biz).managed.get(this.id));
  if (lost !== null) {
    return { ok: false, reason: `the controller of ${this.name} does not answer: ${lost}` };
  }
  if (act === 'light') {
    if (!lights.delete(this.id)) {
      lights.add(this.id);
    }
    return { ok: true };
  }
  if (act === 'off' && this.startsIn > 0) {
    this.startsIn = 0; // (off for a swap: it stays off)
    return { ok: true };
  }
  if (this.powered === (act === 'on')) {
    return { ok: false, reason: `${this.name} is ${this.powered ? 'on' : 'off'} already` };
  }
  if (act === 'restart') {
    this.powerCycle();
    return { ok: true };
  }
  return this.powerButton();
}
