// What the game says is in a server, by the rows of the model (docs/render/rack.md "The hands"): `MachineSummary.rack` names each part by its slot.
import { BOARD_TIERS, getSpec } from '@/features/board/sim/specs';
import type * as specsTypes from '@/features/board/sim/specs';
import type * as cardspotTypes from './cardspot';
import { emptyFit } from './handparts';
import type * as handpartsTypes from './handparts';

type Row = handpartsTypes.Row;

/** The slots of the game by the rows of the model: `socket-s1` is the second processor. */
const ROW_OF: Readonly<Partial<Record<string, Row>>> = {
  'socket-s': 'cpu',
  'heatsink-s': 'heatsink',
  dimm: 'dimm',
  pcie: 'card',
  'fan-bay': 'fan',
  'drive-bay': 'caddy',
  'psu-bay': 'psu',
};
const SLOT = /^(?<name>.*?)(?<k>\d+)$/u;

/** The row and the place of a slot; null: the model shows no part there (the security module's). */
export function placeOf(slot: string): { row: Row; k: number } | null {
  const { name = '', k = '' } = SLOT.exec(slot)?.groups ?? {},
    row = ROW_OF[name];
  return row === undefined ? null : { row, k: Number(k) };
}

/** What is in each place, from the game's list (`slot=spec slot=spec`). */
export function fitOf(parts: string): handpartsTypes.Fit {
  const fit = emptyFit();
  for (const one of parts.split(' ')) {
    const [slot = '', spec = ''] = one.split('='),
      at = placeOf(slot);
    if (at && at.k < fit[at.row].length) {
      fit[at.row][at.k] = spec;
    }
  }
  return fit;
}

/** The look of the server's board (`tiers.ts`), from the same list: `board=<tier>`. */
export function boardOf(parts: string): string | undefined {
  const tier = /(?:^| )board=(?<n>\d+)/u.exec(parts)?.groups?.['n'];
  return tier === undefined ? undefined : BOARD_TIERS[Number(tier)]?.visual;
}

const specOf = (id: string | null) => (id === null ? undefined : getSpec(id));
export const cpuOf = (id: string | null): specsTypes.CpuSpec | null => {
  const spec = specOf(id);
  return spec?.kind === 'cpu' ? spec : null;
};
/** The look of a part (`tiers.ts`); null: none is there. */
export const lookOf = (id: string | null): string | null => specOf(id)?.visual ?? null;
export const cardOf = (id: string | null): cardspotTypes.ServerCard | null => {
  const spec = specOf(id);
  return spec?.kind === 'nic' || spec?.kind === 'gpu' || spec?.kind === 'npu'
    ? { kind: spec.kind, visual: spec.visual }
    : null;
};
