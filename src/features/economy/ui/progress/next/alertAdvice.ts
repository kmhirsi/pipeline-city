// What the alerts of the machine in view ask for, with the button that does it (docs/UI.md "The next step"). An alert that is no trouble now, or that nothing the player
// can have helps, gives no advice: the list of alerts still says it. Pure.
import type { Alert } from '@/features/board/sim/alerts/types';
import { nameOf, shareOf } from './advice';
import type * as advice from './advice';
import { needsRoom, ruleOf } from './alertRules';
import * as stops from './stops';

type Ask = advice.Ask;

const weightOf = ({ s }: Ask, { id, level }: Alert): advice.Weight => {
  if (id === 'link-down' || (level === 'bad' && s.powered)) {
    return 'unready';
  }
  return level === 'bad' ? 'stopped' : 'slow';
};

/** What helps when the player can have no part for it: he sells one, or he earns the money. */
function until({ s }: Ask, alert: Alert): Pick<advice.Advice, 'why' | 'fix'> {
  if (needsRoom(alert)) {
    return {
      why: `${alert.text} Take out a part that you can do without.`,
      fix: { label: 'Show me', act: { go: { to: 'alert', alert } } },
    };
  }
  const sells = s.inventory.some((i) => (i.sellPrice ?? 0) > 0);
  return {
    why: `${alert.text} ${sells ? 'You have no money for the part: sell one that you do not use.' : 'You have no money for the part yet.'}`,
    fix: sells ? { label: 'Open Parts', act: { go: { to: 'parts' } } } : null,
  };
}

/** The network of the machine in view: its own cable, or a jack for it. */
function lineOf(a: Ask, alert: Alert): advice.Advice[] {
  const m = a.machines.find((x) => x.id === a.view);
  if (!m || (alert.id !== 'lan-out' && alert.id !== 'no-jack')) {
    return [];
  }
  return alert.id === 'lan-out' ? [stops.lanOut(a, m.id, m.name)] : stops.noJack(a, m);
}

function one(a: Ask, alert: Alert): advice.Advice[] {
  const rule = ruleOf(alert),
    help = rule?.(a, alert) ?? null,
    weight = weightOf(a, alert);
  // (a machine that stands still is news also when nothing helps now; what only slows it down is not)
  if (!rule || (!help && weight !== 'stopped')) {
    return lineOf(a, alert);
  }
  const where = a.machines.length > 1 ? ` (${nameOf(a)})` : '';
  return [
    {
      id: `alert:${alert.id}`,
      weight,
      cost: shareOf(a) * (weight === 'slow' ? 0.5 : 1),
      machine: a.view,
      head: `${alert.title}${where}`,
      ...(help ?? until(a, alert)),
    },
  ];
}

/** The advice for the machine in view. In Parts it has no cords, and it needs none. */
export function alertAdvice(a: Ask): advice.Advice[] {
  if (a.machines.some((m) => m.id === a.view && (m.place === null || m.starts === true))) {
    return [];
  }
  const all = a.alerts.flatMap((x) => one(a, x));
  return all.filter((x, i) => all.findIndex((y) => y.id === x.id) === i);
}
