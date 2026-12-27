// The news: the changes of demand, drawn ahead of time, and the rivals' moves. An item says what will happen and when; it comes true then.

import type { Prng } from '@/core/sim/prng';
import { CLIENT_TYPES, RIVAL_IDS, RIVALS, TYPE_IDS, typeLevel } from './clientTypes';
import { MARKET, MINUTE, NEWS, RIVAL } from './config';
import { lossOf, rivalNow } from './market';
import type { BusinessState, ClientType, NewsItem, PerType, RivalId } from './types';

/** Why demand moves, by type: up, then down. The screen adds how much. */
const REASONS: Readonly<Record<ClientType, { up: readonly string[]; down: readonly string[] }>> = {
  everyday: {
    up: ['Tax forms are due', 'The library closes its computer room', 'School projects are due'],
    down: ['The holidays start', 'The town hall opens free computers'],
  },
  maths: {
    up: ['House prices jump', 'The observatory opens to visitors', 'A bridge has to be checked'],
    down: ['The banks stop their loan offers', 'The observatory closes for the season'],
  },
  data: {
    up: ['Shops count their stock', 'The museum lists its whole archive', 'A survey of the town starts'],
    down: ['The archives close for repairs', 'The survey of the town is over'],
  },
  web: {
    up: ['A big match will be on', 'The town festival sells tickets', 'A local song is a hit'],
    down: ['The festival is over', 'The match season ends'],
  },
  secure: {
    up: ['A new privacy law starts', 'Two shops lost their client lists', 'The bank renews its papers'],
    down: ['The privacy checks are over', 'The bank does its own checks for now'],
  },
  compute: {
    up: ['A film studio comes to town', 'Storm season needs forecasts', 'The university starts a project'],
    down: ['The film is finished', 'The university term ends'],
  },
};

const pick = <T>(rng: Prng, list: readonly T[]): T | undefined => list[rng.nextInt(list.length)];

/** Where a type's demand will be once the known news has come true. */
function goalAhead(s: BusinessState, type: ClientType): number {
  let { goal } = s.types[type];
  for (const n of s.news.filter((x) => x.type === type && x.done !== true)) {
    goal *= n.mul ?? 1;
  }
  return goal;
}

const inBounds = (x: number): boolean => x >= MARKET.demand[0] - 1e-9 && x <= MARKET.demand[1] + 1e-9;

/** Up or down: away from a bound when only one side fits, else by a draw that leans back towards the normal demand. */
function drawMul(rng: Prng, goal: number): number {
  const leanUp = rng.next() < 0.5 + (1 - goal) * 0.8;
  const drawn = pick(rng, leanUp ? NEWS.up : NEWS.down) ?? 1;
  if (inBounds(goal * drawn)) {
    return drawn;
  }
  // The other way always fits: the bounds are wider than the largest step.
  return leanUp ? NEWS.down[0] : NEWS.up[0];
}

/** Draws the next change of demand, for a type that the level has reached. */
function drawNews(s: BusinessState, rng: Prng, at: { tick: number; level: number }): NewsItem {
  const type = pick(
    rng,
    TYPE_IDS.filter((t) => typeLevel(t) <= at.level),
  );
  const chosen = type ?? 'everyday';
  const mul = drawMul(rng, goalAhead(s, chosen));
  const up = mul > 1;
  const text = pick(rng, up ? REASONS[chosen].up : REASONS[chosen].down) ?? '';
  return { id: s.nextId++, at: at.tick, type: chosen, text, up, mul };
}

/** Keeps the next changes of demand known ahead of time. */
export function planNews(s: BusinessState, rng: Prng, now: { tick: number; level: number }): void {
  const known = s.news.filter((n) => n.mul !== undefined && n.done !== true);
  let last = Math.max(0, ...known.map((n) => n.at));
  for (let i = known.length; i < NEWS.ahead; i++) {
    const [lo, hi] = NEWS.gap;
    const gap = last === 0 && s.marketOpened === now.tick ? NEWS.first : lo + rng.nextInt(hi - lo + 1);
    last = Math.max(last, now.tick) + gap * MINUTE;
    s.news.push(drawNews(s, rng, { tick: last, level: now.level }));
  }
}

/** What an item does when its time comes. */
function apply(s: BusinessState, n: NewsItem): void {
  n.done = true;
  if (n.mul !== undefined) {
    s.types[n.type].goal *= n.mul;
  }
  if (n.move) {
    const r = s.rivals[n.type][n.move.rival];
    if (n.move.kind === 'ad') {
      r.adUntil = n.at + RIVAL.adMinutes * MINUTE;
    } else {
      r.cuts += n.move.kind === 'cut' ? 1 : -1;
    }
  }
}

/** The items whose time has come happen; old ones leave the list. */
export function landNews(s: BusinessState, tick: number): void {
  for (const n of s.news) {
    if (n.done !== true && tick >= n.at) {
      apply(s, n);
    }
  }
  s.news = s.news.filter((n) => n.done !== true || tick < n.at + NEWS.kept * MINUTE);
}

const canMove = (s: BusinessState, type: ClientType, id: RivalId): boolean => {
  const r = s.rivals[type][id];
  return RIVALS[id].answer === 'ad' ? r.adUntil === null : RIVAL.cut ** (r.cuts + 1) <= RIVAL.most;
};

type Move = NonNullable<NewsItem['move']>;

/** The answer in a type: the strongest rival that still can, when the player has taken enough; or a cut taken back, when it has not. */
function answerIn(s: BusinessState, type: ClientType, pull: number): Move | null {
  const loss = lossOf(s, type, pull);
  if (loss > RIVAL.loss) {
    const [rival] = RIVAL_IDS.filter((id) => canMove(s, type, id)).toSorted(
      (a, b) => rivalNow(s, type, b) - rivalNow(s, type, a),
    );
    return rival === undefined ? null : { rival, kind: RIVALS[rival].answer };
  }
  const cutter = loss < RIVAL.calm ? RIVAL_IDS.find((id) => s.rivals[type][id].cuts > 0) : undefined;
  return cutter === undefined ? null : { rival: cutter, kind: 'raise' };
}

function moveText({ rival, kind }: Move, type: ClientType): string {
  const { name } = RIVALS[rival];
  const work = CLIENT_TYPES[type].name;
  if (kind === 'ad') {
    return `${name} runs a campaign for ${work} for ${RIVAL.adMinutes} minutes`;
  }
  return `${name} ${kind === 'cut' ? 'cuts' : 'raises'} its price for ${work}`;
}

/** The rivals look at each type and announce a move, seldom enough to leave the player time. */
export function rivalsAnswer(
  s: BusinessState,
  { tick, pull, types }: { tick: number; pull: PerType; types: readonly ClientType[] },
): void {
  for (const type of types) {
    if (s.answered[type] >= 0 && tick < s.answered[type] + RIVAL.rest * MINUTE) {
      continue;
    }
    const move = answerIn(s, type, pull[type]);
    if (move) {
      s.answered[type] = tick;
      const at = tick + RIVAL.notice * MINUTE;
      s.news.push({ id: s.nextId++, at, type, text: moveText(move, type), up: move.kind !== 'raise', move });
    }
  }
}
