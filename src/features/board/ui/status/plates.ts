// The plates of the machines out of view: one for each PC, and one for a whole rack once more than one of its servers is out of view, so that ten machines do not
// cover the room. Pure.

import { machineWord } from '@/core/ui/logicMachine';
import type * as words from '@/core/ui/logicPlain';
import { RACK_IDS, RACKS } from '@/worker/game/site/racks';
import type { MachineSummary } from '@/worker/protocol';

export interface Plate {
  key: string;
  name: string;
  word: string;
  tone: words.Plain['tone'];
  warnings: string[];
  /** The machine that a click shows; null: the page of the racks. */
  machine: number | null;
  /** The plate stands at the case of this one. */
  at: number;
}

function machinePlate(m: MachineSummary): Plate {
  const { word, tone } = machineWord(m);
  return {
    key: `machine${m.id}`,
    name: m.name,
    word,
    tone,
    warnings: m.warnings.map((w) => w.text),
    machine: m.id,
    at: m.id,
  };
}

function rackPlate(name: string, servers: readonly MachineSummary[]): Plate {
  const on = servers.filter((m) => m.powered).length,
    bad = servers.find((m) => machineWord(m).tone === 'bad');
  let tone: Plate['tone'] = on === servers.length ? 'ok' : 'idle';
  if (bad) {
    tone = 'bad';
  }
  return {
    key: name,
    name,
    word: bad ? `${bad.name}: ${machineWord(bad).word}` : `${on} of ${servers.length} servers on`,
    tone,
    warnings: servers.flatMap((m) => m.warnings.map((w) => `${m.name}: ${w.text}`)),
    machine: null,
    at: servers[0]?.id ?? 0,
  };
}

export function platesOf(machines: readonly MachineSummary[], inView: number): Plate[] {
  const out = machines.filter((m) => m.id !== inView),
    racks = RACK_IDS.filter((rack) => out.filter((m) => m.rack?.id === rack).length > 1);
  return [
    ...out.filter((m) => !racks.some((rack) => rack === m.rack?.id)).map((m) => machinePlate(m)),
    ...racks.map((rack) => {
      const { name } = RACKS[rack];
      return rackPlate(
        `${name.charAt(0).toUpperCase()}${name.slice(1)}`,
        machines.filter((m) => m.rack?.id === rack),
      );
    }),
  ];
}
