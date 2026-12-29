// Game feature: the short account of a machine (`MachineSummary`), cheap enough to send for every machine with each snapshot. Every export is a `Game`
// method (see game.ts). What it reads (`recentPay`, `loadAvg`, `made`) is a meter of this session: not saved, and it changes nothing in the game.

import { bootCheck, deviceSpec } from '../../features/board/sim';
import { cordOf } from '../../features/board/sim/cableList';
import { typesTo } from '../../features/network/sim/doers';
import { worthOf } from '../../features/economy/sim/whole';
import * as portNeeds from '../../features/network/sim/portNeeds';
import { cutWarnings, siteWarnings } from '../../features/site/sim/siteWarnings';
import type { Game } from './game';
import { heatOf, serverCare, setWarnings, wearWarning } from './summaryServer';
import { waitWarnings, workOf } from './summaryWork';
import type { MachineSummary, MachineWarning } from './typesFleet';

/** The window of the rates: a minute of game time (`programRate.ts` uses the same). */
const MINUTE = 60;
/** The load follows the cores over about this many ticks. */
const LOAD_TICKS = 20;

/** Money this machine brought in (or cost, below 0) at this tick; `programs` says how many programs it paid for. */
export function meterPay(this: Game, pay: number, programs = 0): void {
  this.recentPay.push({ tick: this.baseTick, pay, programs });
  this.made.jobs += programs;
  this.made.money += Math.max(0, pay);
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

function warningsOf(g: Game): MachineWarning[] {
  const out = cutWarnings(g);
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

/** A machine that is off says what keeps it from the start. */
function cannotStart(g: Game): Pick<MachineSummary, 'cannot'> {
  if (g.powered) {
    return {};
  }
  const { noPower, post } = bootCheck(g.board, g.cables),
    cannot = noPower ?? post?.reason;
  return cannot === undefined ? {} : { cannot };
}

export function machineSummary(this: Game): MachineSummary {
  const recent = this.recentPay.filter((p) => p.tick > this.baseTick - MINUTE);
  return {
    id: this.id,
    kind: this.kind,
    name: this.name,
    powered: this.powered,
    ...(this.startsIn > 0 ? { starts: true as const } : {}),
    ...cannotStart(this),
    phase: this.currentPhase(),
    programsPerMinute: recent.reduce((n, p) => n + p.programs, 0),
    incomePerMinute: recent.reduce((n, p) => n + p.pay, 0),
    made: { ...this.made },
    ...workOf(this),
    load: this.loadAvg,
    wallW: this.wallW,
    clients: typesTo(this),
    offline: this.linkUsable ? null : (this.link.reason ?? 'not on the network'),
    lacks: this.biz.machines.length > 1 ? portNeeds.lacksOf(this) : {},
    slow: this.biz.machines.length > 1 ? portNeeds.slowOf(this) : [],
    warnings: warningsOf(this),
    worth: worthOf(this),
    ...(this.kind === 'pc' ? { place: this.place, caseTier: this.board.caseTier } : {}),
    ...rackPlace(this),
    ...serverCare(this),
    ...heatOf(this),
  };
}
