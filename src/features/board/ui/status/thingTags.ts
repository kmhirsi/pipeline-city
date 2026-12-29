// What the plates of the room's other things say: a server rack, for all the servers in it, and the desk's laptop, for the business (docs/UI.md "Status overlay").
// Each stands at its world id. Pure.
import { rackTitle } from '@/core/ui/logicRack';
import type { Plain } from '@/core/ui/logicPlain';
import type { BusinessSnap } from '@/features/business/sim/snapTypes';
import { CLIENT_TYPES } from '@/features/business/sim/clientTypes';
import { minutes, shortGain } from '@/features/business/ui/format';
import { LAPTOP_ID } from '@/features/room/render/three/laptop/plan';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { nameAndState, stateOf } from './tagWords';

export interface Thing extends Pick<Plain, 'word' | 'tone'> {
  /** Its world id. */
  id: string;
  name: string;
  /** Programs a minute of all that is in it; null: it runs none. */
  rate: number | null;
  /** What is wrong in it. */
  texts: readonly string[];
  /** The servers in it. */
  machines: readonly MachineSummary[];
  title: string;
}

type Rack = Pick<Snapshot['site']['racks'][number], 'id'>;

/** The rack's servers in few words, short enough to stand beside the rate: a failure, else how many of them work now. */
function rackWord(ms: readonly MachineSummary[]): Pick<Plain, 'word' | 'tone'> {
  const worst = stateOf(ms),
    busy = ms.filter((m) => stateOf([m]).tone === 'ok').length,
    { word } = stateOf(ms.slice(0, 1));
  if (worst.tone === 'bad') {
    return worst;
  }
  if (ms.length > 1) {
    return {
      word: busy === ms.length ? `${busy} running` : `${busy} of ${ms.length} busy`,
      tone: busy > 0 ? 'ok' : worst.tone,
    };
  }
  return { word: word.split(' ', 1)[0] ?? word, tone: worst.tone };
}

/** The racks of the room, but for the one that the machine in view stands in: that one's own tag is over it. */
export function rackThings(
  racks: readonly Rack[],
  machines: readonly MachineSummary[],
  inView: string | null,
): Thing[] {
  return racks
    .filter(({ id }) => `rack.${id}` !== inView)
    .map((r) => {
      const ms = machines.filter((m) => m.rack?.id === r.id),
        name = rackTitle(r.id),
        servers = ms.length > 0,
        { word, tone } = servers ? rackWord(ms) : { word: 'Empty', tone: 'idle' as const },
        texts = ms.flatMap((m) => m.warnings.map((w) => `${m.name}: ${w.text}`)),
        list = servers ? ms.map((m) => nameAndState(m)).join(', ') : 'No server yet';
      return {
        id: `rack.${r.id}`,
        name,
        word,
        tone,
        rate: servers ? ms.reduce((n, m) => n + m.programsPerMinute, 0) : null,
        texts,
        machines: ms,
        title: [`${name}. ${list}`, ...texts, 'Click to go there'].join('. '),
      };
    });
}

/** The campaign that runs, for the plate and for its tooltip: whose clients it brings, and how long it has left when it ends by itself; or how many run. */
function campaign(b: BusinessSnap): { short: string; long: string } | null {
  const [first, ...more] = (b.market?.campaigns ?? []).filter((c) => !c.over);
  if (!first) {
    return null;
  }
  const left = first.minutesLeft === null ? '' : `, ${minutes(first.minutesLeft)} left`,
    { name } = CLIENT_TYPES[first.type],
    all = `${more.length + 1} campaigns`;
  return more.length > 0
    ? { short: all, long: `${all} run` }
    : { short: `Ad: ${name}${left}`, long: `An ad for ${name.toLowerCase()} clients runs${left}` };
}

/** The laptop: the profit a minute, and the campaign that runs. Null before the level that brings its first screen. */
export function laptopThing(b: BusinessSnap | null | undefined): Thing | null {
  if (!b) {
    return null;
  }
  const { profit } = b.accounts,
    ad = campaign(b),
    word = profit === null ? 'No profit yet' : `${shortGain(profit)}/min`;
  return {
    id: LAPTOP_ID,
    name: ad?.short ?? 'Laptop',
    word,
    tone: profit === null || Math.round(profit) === 0 ? 'idle' : (profit > 0 && 'ok') || 'bad',
    rate: null,
    texts: [],
    machines: [],
    title: [
      `Your business: ${profit === null ? 'no profit measured yet' : `${shortGain(profit)} profit a minute`}`,
      ad?.long ?? 'No campaign runs',
      'Click to open the laptop',
    ].join('. '),
  };
}
