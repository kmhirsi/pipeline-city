// Game feature: the short account of a machine (`MachineSummary`), cheap enough to send for every machine with each snapshot. Every export is a `Game`
// method (see game.ts). What it reads (`recentPay`, `loadAvg`) is a meter of this session: not saved, and it changes nothing in the game.

import { deviceSpec } from '../../features/board/sim';
import { cordOf } from '../../features/board/sim/cableList';
import { CLIENT_PORTS } from '../../features/network/sim/ports';
import * as portNeeds from '../../features/network/sim/portNeeds';
import { CLIENT_TYPES } from '../../features/business/sim/clientTypes';
import { tooLongAt } from '../../features/economy/sim/waiting';
import { siteWarnings } from '../../features/site/sim/siteWarnings';
import type { Game } from './game';
import { heatOf, serverCare, setWarnings, wearWarning } from './summaryServer';
import type { MachineSummary, MachineWarning } from './typesFleet';

/** The window of the rates: a minute of game time (`programRate.ts` uses the same). */
const MINUTE = 60;
/** The load follows the cores over about this many ticks. */
const LOAD_TICKS = 20;

/** Money this machine brought in (or cost, below 0) at this tick; `programs` says how many programs it paid for. */
export function meterPay(this: Game, pay: number, programs = 0): void {
  this.recentPay.push({ tick: this.baseTick, pay, programs });
  const [oldest] = this.recentPay;
  if (oldest !== undefined && oldest.tick <= this.baseTick - 2 * MINUTE) {
    this.recentPay = this.recentPay.filter((p) => p.tick > this.baseTick - MINUTE);
  }
}

export function meterLoad(this: Game, busy: boolean): void {
  const now = busy ? Math.max(1, this.machine.busyCores()) / this.machine.hardwareCores() : 0;
  this.loadAvg += (now - this.loadAvg) / LOAD_TICKS;
}

function partWarnings(g: Game): MachineWarning[] {
  const out: MachineWarning[] = [];
  for (const d of g.board.devices) {
    const { name } = deviceSpec(d),
      wear = wearWarning(d);
    if (wear) {
      out.push(wear);
    } else if (d.burnt === true) {
      out.push({ kind: 'burnt', text: `${name} burnt out` });
    } else if (g.powered && (g.thermal.state(d.id)?.throttle ?? 1) < 1) {
      out.push({ kind: 'hot', text: `${name} is slowed by heat` });
    }
    if (g.disks.get(d.id)?.mount === 'damaged') {
      out.push({ kind: 'drive', text: `${name} is damaged` });
    }
  }
  return [...out, ...setWarnings(g)];
}

/** Its clients wait: the reputation of the whole business falls for it, so it says what helps. */
function waitWarnings(g: Game): MachineWarning[] {
  const client = tooLongAt(g);
  return client === null
    ? []
    : [{ kind: 'wait', text: `${CLIENT_TYPES[client].name} clients wait too long: share them, or raise the price` }];
}

function warningsOf(g: Game): MachineWarning[] {
  const out: MachineWarning[] = [];
  const cut = g.cutReason();
  if (cut !== null) {
    out.push({ kind: 'power', text: cut });
  }
  const fault = g.fault();
  if (g.postError) {
    out.push({ kind: 'post', text: g.postError.reason });
  } else if (fault !== null) {
    out.push({ kind: 'fault', text: fault });
  }
  if (g.networkLinked && g.lan !== null && !g.linkUsable && g.link.reason !== null) {
    out.push({ kind: 'link', text: g.link.reason });
  }
  return [...out, ...siteWarnings(g), ...waitWarnings(g), ...partWarnings(g)];
}

function rackPlace(g: Game): Pick<MachineSummary, 'rack'> {
  const at = g.biz.site.racks.serverAt(g.id);
  if (!at) {
    return {};
  }
  const { devices } = g.board,
    parts = [`board=${g.board.tier}`, ...devices.map((d) => `${d.slot}=${d.spec}`)].join(' '),
    cords = devices.filter((d) => d.slot.startsWith('psu-bay') && g.cables[cordOf(d.slot)] !== true).map((d) => d.slot),
    loose = [...cords, ...(g.cables['lan'] === true ? [] : ['lan'])];
  return { rack: { id: at.rack, unit: at.gear.unit, parts, loose } };
}

export function machineSummary(this: Game): MachineSummary {
  const recent = this.recentPay.filter((p) => p.tick > this.baseTick - MINUTE);
  return {
    id: this.id,
    kind: this.kind,
    name: this.name,
    powered: this.powered,
    phase: this.currentPhase(),
    programsPerMinute: recent.reduce((n, p) => n + p.programs, 0),
    incomePerMinute: recent.reduce((n, p) => n + p.pay, 0),
    load: this.loadAvg,
    wallW: this.wallW,
    clients: CLIENT_PORTS.filter((p) => this.biz.serversFor(p.classes[0] ?? '').includes(this)).map((p) => p.id),
    offline: this.linkUsable ? null : (this.link.reason ?? 'not on the network'),
    lacks: this.biz.machines.length > 1 ? portNeeds.lacksOf(this) : {},
    slow: this.biz.machines.length > 1 ? portNeeds.slowOf(this) : [],
    warnings: warningsOf(this),
    ...rackPlace(this),
    ...serverCare(this),
    ...heatOf(this),
  };
}
