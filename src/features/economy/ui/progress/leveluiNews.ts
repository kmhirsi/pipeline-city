// What a new level changes besides the parts it opens: the pay, the kinds of client, the screens of the laptop and how patient the clients are. The level-up
// card says it in a few lines. Pure.
import { UNLOCK } from '@/features/business/sim/config';
import { ECONOMY } from '../../sim/economy';
import { levelRows } from '../../sim/levels';
import { MIND } from '../../sim/repCause';
import * as leveluiIcons from './leveluiIcons';
import type { IconKey } from './leveluiIcons';

interface LevelNews {
  id: 'pay' | 'jobs' | 'laptop' | 'patience';
  icon: IconKey;
  text: string;
}

/** What the laptop gets at a level. */
const LAPTOP: Readonly<Record<number, string>> = {
  [UNLOCK.accounts]: 'Your laptop now keeps the accounts',
  [UNLOCK.marketing]: 'Marketing and the market open on your laptop',
  [UNLOCK.rivals]: 'Other workshops now want your clients',
  [UNLOCK.servers]: 'The Servers page opens on your laptop',
};

/** "Scans, Database and Web". */
function listed(names: readonly string[]): string {
  const last = names.at(-1) ?? '';
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${last}` : last;
}

/** The news of `level`, the best first. */
export function newsOf(level: number): LevelNews[] {
  const rows = levelRows(),
    row = rows.find((r) => r.level === level),
    before = rows.find((r) => r.level === level - 1),
    out: LevelNews[] = [];
  if (!row || !before) {
    return out;
  }
  const more = Math.round((row.payMul / before.payMul - 1) * 100);
  if (more > 0) {
    out.push({ id: 'pay', icon: 'dollar', text: `Every job pays ${more}% more` });
  }
  // (contracts for cloud storage do not come by themselves, and need a much later OS)
  const jobs = row.newJobs.filter((id) => id !== 'cloud').map((id) => leveluiIcons.JOB_CLASS_LABEL[id]?.label ?? id);
  if (jobs.length > 0) {
    out.push({ id: 'jobs', icon: 'box', text: `New clients: ${listed(jobs)}` });
  }
  const laptop = LAPTOP[level];
  if (laptop !== undefined) {
    out.push({ id: 'laptop', icon: 'screen', text: laptop });
  }
  const step = level - ECONOMY.friendlyLevel;
  if (step >= 1 && step <= MIND.length + 1) {
    const text = step === 1 ? 'Slow work can now lower your reputation' : 'Slow work now costs more reputation';
    out.push({ id: 'patience', icon: 'clock', text });
  }
  return out;
}
