// What the part tables say: a supply too small, a card with no lead, a regulator over its rating (`checkCompat`), as alerts. Pure.
import { checkCompat } from '../compat';
import type { Board, CompatIssue } from '../index';
import type { Alert } from './types';
import { alertOf, sentence } from './words';

const BIGGER = 'Fit a bigger power supply, or lower the clock.';
const BOARD = 'Fit a better motherboard, or lower the CPU clock.';
const MEMORY = 'Fit fewer or slower sticks, or a better motherboard.';

interface Words {
  title: string;
  fix: string;
  /** Where the mark stands when it is not the part of the issue. */
  at?: string;
}

/** The words of each issue; no fix where the message gives it (one with no entry gets its message's first words). The heat has its own check (`heat.ts`), and what is missing too (`setup.ts`). */
const WORDS: Record<string, Words> = {
  'psu-trip': { title: 'Supply trips', fix: BIGGER },
  'psu-brownout': { title: 'Supply too small', fix: BIGGER },
  'pcie-leads': { title: 'Card has no power lead', fix: 'Fit a power supply with enough PCIe leads.' },
  'vrm-burn': { title: 'Board will burn out', fix: BOARD, at: 'vrm' },
  'vrm-overload': { title: 'Board crashes under load', fix: '', at: 'vrm' },
  'ram-vrm-burn': { title: 'Memory will burn the board', fix: MEMORY, at: 'vrm2' },
  'ram-vrm-overload': { title: 'Memory crashes the machine', fix: '', at: 'vrm2' },
};

const LEFT_OUT = new Set(['psu-missing', 'cpu-cooling']);

const ofIssue = (i: CompatIssue): Alert => {
  const w = WORDS[i.id];
  return alertOf({
    id: i.id,
    level: i.severity === 'error' ? 'bad' : 'warn',
    title: w?.title ?? sentence(i.message.split(/[.:]/u)[0] ?? i.id),
    text: i.message,
    fix: w?.fix ?? '',
    part: i.part,
    at: w?.at ?? i.part,
  });
};

/** The issues that break the machine or make it run badly. The tips are advice, not alerts. */
export const supplyAlerts = (board: Board): Alert[] =>
  checkCompat(board)
    .filter((i) => i.severity !== 'tip' && !LEFT_OUT.has(i.id))
    .map((i) => ofIssue(i));
