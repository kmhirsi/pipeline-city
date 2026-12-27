// The plates of a rack's overlay: one on the front of each device by what it does (docs/render/rack.md "The overlays"). A server that is out on its rails has none.
import { heatOf } from '@/core/render/three/thermal';
import type * as netTypes from '../../power/net';
import { levelIn } from '../runs';
import type * as stateTypes from '../state';
import { facesOf, gearFace } from './marks';
import type * as marksTypes from './marks';
import type * as wiresTypes from './wires';
import { switchDraw } from './words';
import type * as wordsTypes from './words';

type Mode = wordsTypes.LensMode;
type Now = wordsTypes.RackNow;

/** The hot end of the scale of the servers' air (°C). */
export const HOT = 50;

/** A server that stands in the rack: its number and its unit. */
export interface Shut {
  k: number;
  unit: number;
}

/** A plate, and what it shows: its light (0 to 1). */
export interface Plate {
  id: string;
  role: netTypes.PowerNode['role'];
  face: marksTypes.Face;
  level: (now: Now) => number;
}

/** How warm the air is at an end of a server that runs, on the scale from the air it takes in. */
const warmth = (s: stateTypes.ServerState | undefined, end: 'inletC' | 'outletC'): number =>
  s?.power === 'on' ? heatOf(s[end], s.inletC, HOT) : 0;

/** How much a server does in the overlay `mode`; one that is off does nothing. */
function doing(mode: Mode, s: wordsTypes.ServerNow | undefined): number {
  if (!s || (mode !== 'power' && s.state.power !== 'on')) {
    return 0;
  } else if (mode === 'power') {
    return levelIn(s.watts);
  }
  return Math.max(0.06, mode === 'net' ? Math.sqrt(s.mbps / 1000) : s.load);
}

/** The plates of a server that stands in the rack: its front, and in the airflow overlay its rear too. */
function ofServer(mode: Mode, { plan }: wiresTypes.Wiring, { k, unit }: Shut): Plate[] {
  const faces = facesOf(plan, unit);
  if (!faces) {
    return [];
  } else if (mode === 'air') {
    return [
      {
        id: `in ${k}`,
        role: 'heat',
        face: faces.front,
        level: (now) => 0.05 + warmth(now.servers[k]?.state, 'inletC'),
      },
      {
        id: `out ${k}`,
        role: 'heat',
        face: faces.rear,
        level: (now) => 0.05 + warmth(now.servers[k]?.state, 'outletC'),
      },
    ];
  }
  const role = mode === 'power' ? 'use' : 'hub';
  return [{ id: `server ${k}`, role, face: faces.front, level: (now) => doing(mode, now.servers[k]) }];
}

/** The plates of the gear: what gives the power on, what takes it, and the switch of the network. */
function ofGear(mode: Mode, { plan }: wiresTypes.Wiring): Plate[] {
  const sw = mode === 'power' || mode === 'net' ? gearFace(plan, 'switch') : null,
    battery = mode === 'power' ? gearFace(plan, 'battery') : null,
    out: Plate[] = [];
  if (sw) {
    const role = mode === 'power' ? 'use' : 'hub';
    out.push({ id: 'switch', role, face: sw, level: (now) => levelIn(switchDraw(now.power)) });
  }
  if (battery) {
    out.push({ id: 'battery', role: 'hub', face: battery, level: (now) => levelIn(now.power.battery?.watts ?? 0) });
  }
  return out;
}

/** The plates of an overlay (none for the Status overlay: it says all in words). `shut`: the servers that stand in the rack. */
export const platesOf = (mode: Mode, wiring: wiresTypes.Wiring, shut: readonly Shut[]): Plate[] =>
  mode === 'status' ? [] : [...shut.flatMap((s) => ofServer(mode, wiring, s)), ...ofGear(mode, wiring)];
