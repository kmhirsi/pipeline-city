// One tick of the room, after its machines: the breakers take what the machines drew, and all of it warms the air. It draws no random number.

import type { Business } from '@/worker/game/business';
import { rackName } from '@/worker/game/site/racks';
import type * as racksTypes from '@/worker/game/site/racks';
import { stepBattery } from './battery';
import { CIRCUITS, continuousW, nameOfOutlet, ratedW } from './circuits';
import { stepClimate } from './climate';
import { FULL_W, stepFull } from './full';
import { deskLoads, switchLoad } from './gear';
import { consumerOf, cutDark, inParts, wakeWaiting } from './machines';
import { noLoads, plug, plugMachine, stepWall, sumW } from './power';
import type { Loads } from './types';

/** The racks that do not wait in Parts. */
const inRoom = ({ site: { racks } }: Business): racksTypes.RackId[] =>
  racks.list.filter((r) => r.place !== null).map((r) => r.id);

/** Plugs in what takes power beside the machines: the desk, the switches of the racks and the air conditioner. */
export function plugRest(biz: Business, out: Loads): void {
  const { power, climate } = biz.site;
  for (const load of deskLoads(biz)) {
    plug(power, out, { load, place: 'desk', outlet: 'room' });
  }
  for (const rack of inRoom(biz)) {
    const load = switchLoad(biz, rack);
    if (load) {
      plug(power, out, { load, place: rack, outlet: power.stripA(rack) });
    }
  }
  if (climate.airCon) {
    const { circuit, drawW } = climate.airCon;
    plug(power, out, {
      load: { id: 'air', name: 'Air conditioner', kind: 'air', watts: drawW },
      place: 'desk',
      outlet: circuit,
    });
  }
}

/** What is plugged in, and what each thing takes now: the battery supplies last, because they pass on what hangs on them. */
function plugged(biz: Business): Loads {
  const { racks, power } = biz.site;
  const out = noLoads(racks);
  for (const g of biz.machines) {
    if (!inParts(g)) {
      plugMachine(power, consumerOf(g), out);
    }
  }
  plugRest(biz, out);
  return out;
}

const watt = (w: number): string => `${Math.round(w)} W`;

/** The battery supply of a rack: it takes from its circuit, or it carries what hangs on it. */
function batteryTick(biz: Business, rack: racksTypes.RackId, loads: Loads): void {
  const { power, climate } = biz.site;
  const battery = power.battery(rack);
  if (!battery) {
    return;
  }
  const circuit = power.batteryCircuit(rack);
  const was = { carried: battery.storeW < 0, shut: battery.shut };
  const watts = sumW(loads[rack] ?? []);
  stepBattery(battery, { watts, wall: power.live(circuit), airC: climate.airC });
  const where = rackName(rack);
  const name = `Battery supply, ${where}`;
  loads[circuit].push({ id: `battery.${rack}`, name, kind: 'battery', watts: battery.wallW, rack });
  if (battery.storeW < 0 && !was.carried) {
    biz.first.note('power', `the battery supply of the ${where} carries ${watt(watts)}: its circuit is dark`);
  }
  if (battery.shut && !was.shut) {
    const why = battery.charge > 0 ? `cannot carry ${watt(watts)}` : 'is empty';
    biz.first.note('fault', `the battery supply of the ${where} ${why}: what hangs on it is off`);
  }
}

function wallTick(biz: Business, loads: Loads): void {
  for (const e of stepWall(biz.site.power, loads)) {
    const spec = CIRCUITS.find((c) => c.id === e.circuit);
    const name = nameOfOutlet(e.circuit).toLowerCase();
    if (spec && e.kind === 'trip') {
      biz.first.note('fault', `the breaker of the ${name} tripped: ${watt(e.watts)} on ${watt(ratedW(spec))}`);
    } else if (spec) {
      biz.first.note(
        'power',
        `the wire of the ${name} is warm: ${watt(e.watts)}, and it is made for ${watt(continuousW(spec))} all day`,
      );
    }
  }
}

export function tickSite(biz: Business): void {
  const { machines, site } = biz;
  const { power, climate } = site;
  const loads = plugged(biz);
  const here = inRoom(biz);
  for (const rack of here) {
    batteryTick(biz, rack, loads);
  }
  // The compressor stands outside: what the air conditioner takes does not stay in the room. What goes into a battery comes out as heat later.
  const wallW = CIRCUITS.reduce((sum, c) => sum + sumW(loads[c.id].filter((l) => l.kind !== 'air')), 0);
  const storeW = here.reduce((sum, rack) => sum + (power.battery(rack)?.storeW ?? 0), 0);
  wallTick(biz, loads);
  const watts = wallW + (climate.airCon?.drawW ?? 0);
  // (a sandbox has no goal: its money and its level are given)
  if (!biz.sandbox && stepFull(power, { watts, rows: biz.trade.s.rows, tick: biz.baseTick })) {
    biz.first.note('power', `the room is full: ${watt(FULL_W)}, and the flat has no more to give`);
  }
  cutDark(machines);
  wakeWaiting(machines);
  const { airCon } = climate;
  stepClimate(climate, wallW - storeW, airCon !== null && airCon.on && power.live(airCon.circuit));
}
