// The cures that take a part away or need a stronger one: too much for the supply or the board, and a stick that slows the others (docs/UI.md "The next step"). Pure.
import { machineAlerts } from '@/features/board/sim/alerts/alerts';
import type { Alert } from '@/features/board/sim/alerts/types';
import { getSpec } from '@/features/board/sim/specs';
import { shortName } from '../../shop/pickerText';
import type { PickerKind } from '../../shop/pickerTypes';
import type { Ask } from './advice';
import { osHas } from './goesIn';
import * as heatFix from './heatFix';
import { partNow } from './partNext';
import { withPart } from './spare';

export type Rule = (a: Ask, alert: Alert) => heatFix.Help | null;

/** Does a lower clock take the alert away? */
function calms({ s }: Ask, id: string, clock: number): boolean {
  const devices = s.devices.map((d) => (d.kind === 'cpu' ? { ...d, requestedClock: clock } : d));
  return !machineAlerts({ ...s, devices }).some((x) => x.id === id);
}

/** Too much for the supply or the board: the normal clock again, then a better part, then a lower clock when that is enough. */
const carry =
  (kind: PickerKind, does: string): Rule =>
  (a, { id }) => {
    const { s, view, view: machine } = a,
      over = heatFix.overclocked(s, machine),
      part = partNow(s, kind),
      min = s.cpuClock?.min;
    if (over) {
      return over;
    }
    if (part) {
      return withPart(a, part, `The ${shortName(part.name)} ${does}.`);
    }
    return min !== undefined && calms(a, id, min) ? heatFix.slower(s, view, min) : null;
  };

export const BIGGER = carry('psu', 'gives enough power');
export const BOARD = carry('board', 'carries these parts');

const bytes = (id: string): number => {
  const spec = getSpec(id);
  return spec?.kind === 'ram' ? spec.sizeBytes : 0;
};

/** The slow stick comes out, when what stays is enough for the OS. */
export const oldStick: Rule = ({ s, view: machine }, { part }) => {
  const d = s.devices.find((x) => x.id === part),
    rest = s.devices.filter((x) => x.kind === 'ram' && x !== d && !x.burnt).reduce((sum, x) => sum + bytes(x.spec), 0);
  if (!d || !osHas(s, rest)) {
    return null;
  }
  const { slot: slotId, spec: id, name } = d;
  return {
    why: `The ${shortName(name)} is slow, and all the memory waits for it. The jobs at work start over.`,
    fix: {
      label: 'Take it out',
      act: { send: [{ type: 'takeOut', slotId, machine }] },
      undo: [{ type: 'buyFit', id, slotId, machine }],
      done: `${shortName(name)} lies in Parts`,
    },
  };
};
