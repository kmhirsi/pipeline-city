// HUD level bar model (docs/PROGRESSION.md "UI the level system needs"). Pure: no DOM, no signals.

import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { fmtNum } from '@/core/ui/logic';
import * as goals from './leveluiGoal';
import { projectGoal } from './leveluiProjects';

export interface LevelBarModel {
  level: number;
  name: string;
  /** Sandbox: the level is the pinned rules level, there is no progress. */
  sandbox: boolean;
  /** The last level: no next threshold, the bar is full and shows a plus. */
  atMax: boolean;
  /** Fill, 0 to 100. */
  pct: number;
  /** "12 / 38" (the score and the next threshold), or the raw score at the last level. */
  label: string;
  /** The line that is always there: what is left to do and what it opens. None in the sandbox. */
  goal?: goals.LevelGoal;
  tooltip: string;
}

/** The levels that bring the pictures and the calculations for many cores. */
const STUDIOS_FROM = 10,
  FIRMS_FROM = 14;

/** Whole client-base points for display (the score is fractional). */
const pts = (n: number): number => Math.floor(n + 1e-9);

/** What the HUD bar shows. Pure: every number comes from `Snapshot.level`. `machines`: the account of each one, for the goal. */
export function levelBar(s: Snapshot, machines: readonly MachineSummary[] = []): LevelBarModel {
  const l = s.level;
  const atMax = l.next === null;
  if (l.sandbox) {
    return {
      level: l.level,
      name: l.name,
      sandbox: true,
      atMax: false,
      pct: 0,
      label: `rules level ${l.level}`,
      tooltip: `Sandbox: the rules (how long clients wait, what they pay, which jobs arrive) are fixed at level ${l.level}, ${l.name}. Change it in the sandbox tools.`,
    };
  }
  const pct = atMax ? 100 : Math.min(100, Math.max(0, l.progress * 100));
  const label = atMax ? `${pts(l.clientBase)}` : `${pts(l.clientBase)} / ${l.next}`;
  const nextRow = l.upcoming[l.level];
  const nextNames = nextRow ? nextRow.unlocks.slice(0, 4).map((u) => u.name) : [];
  const more = nextRow && nextRow.unlocks.length > 4 ? ` and ${nextRow.unlocks.length - 4} more` : '';
  const lines = [
    `Level ${l.level}: ${l.name}.`,
    atMax
      ? `Client base ${pts(l.clientBase)}: you are at the top level.`
      : `Client base ${pts(l.clientBase)} of ${l.next} for level ${l.level + 1}.`,
    'Client base is how many clients trust you: every job you finish for a client adds to it, a little more when you are quick.',
    ...(l.level >= STUDIOS_FROM ? ['A graphics or AI job comes from a studio: it counts as two clients.'] : []),
    ...(l.level >= FIRMS_FROM ? ['A calculation for many cores comes from a firm: it counts as three clients.'] : []),
    `Clients wait about ${Math.round(s.patience.deadlineTicks)} s. Payouts are x${fmtNum(l.payMul, 2)}.`,
  ];
  if (nextRow) {
    lines.push(`Next level unlocks: ${nextNames.join(', ')}${more}.`);
  }
  lines.push('Click for all the levels.');
  const goal =
    projectGoal(s, machines) ?? goals.pcGoal(s) ?? goals.rackGoal(s) ?? goals.levelGoal(l, pts(l.clientBase));
  return { level: l.level, name: l.name, sandbox: false, atMax, pct, label, goal, tooltip: lines.join(' ') };
}

// ---------- milestone screen ----------
