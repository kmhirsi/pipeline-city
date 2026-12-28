// What the heat is read from (`HeatIn`): in the worker the thermal model itself, on the page the snapshot of the machine in view. Pure.
import type { Snapshot } from '@/worker/game/types';
import { boardOf, cablesNow } from '../alerts/facts';
import type { AirZoneId } from '../airflow';
import type { ThermalModel } from '../thermal';
import type { HeatIn } from './types';

export function heatOfModel(th: ThermalModel, machine: Pick<HeatIn, 'board' | 'cables' | 'airCon'>): HeatIn {
  return {
    ...machine,
    airC: th.ambientC,
    tempOf: (id) => th.state(id)?.tempC ?? th.ambientC,
    vrmC: th.vrm.tempC,
    ramVrmC: th.ramVrm.tempC,
    air: th.air,
    loop: th.loopSide ? { coolantC: th.loopC, side: th.loopSide } : null,
    psuFactor: th.power.psuFactor,
  };
}

const STILL = { flow: 0, riseC: 0 };

export function heatOfSnapshot(
  s: Pick<Snapshot, 'boardTier' | 'caseTier' | 'devices' | 'board' | 'cables' | 'site' | 'power'>,
): HeatIn {
  const temps = new Map(s.devices.map((d) => [d.id, d.tempC])),
    { airC, airCon } = s.site.climate,
    area = (id: AirZoneId): HeatIn['air'][AirZoneId] => s.board.air.find((a) => a.id === id) ?? STILL;
  return {
    board: boardOf(s),
    cables: cablesNow(s),
    airC,
    tempOf: (id) => temps.get(id) ?? airC,
    vrmC: s.board.vrm.tempC,
    ramVrmC: s.board.ramVrm.tempC,
    air: { north: area('north'), cards: area('cards'), bay: area('bay') },
    loop: s.board.loop,
    psuFactor: s.power.psuFactor,
    airCon: Boolean(airCon),
  };
}
