/* oxlint-disable import/max-dependencies -- one module's view: its two kinds of die, its copper and its replay */
// The cache module's view (helperview.ts): the tag chip's die, the four data chips' dies with the lines in use, and an access on its way: the address into the
// tag chip, both tags read and compared, then the line out of a data chip (a hit) or into it from the memory sticks (a miss).

import { Container } from 'pixi.js';
import type { Theme } from '@/core/render/theme';
import { ModEvent } from '../sim/modcache';
import type * as modcacheTypes from '../sim/modcache';
import type * as simTypes from '../sim/view';
import { DataDie } from './datadie';
import type * as dataTypes from './datadie';
import { DiePanel } from './diepanel';
import type * as geoTypes from './helpergeo';
import { DATA_DIE, TAG_PLAN } from './helperplans';
import type * as planTypes from './helperplans';
import { ModuleCopper, lay } from './moduleview';
import type * as moduleTypes from './moduleview';
import { Replay, phaseAt } from './replay';
import { TAG_SYMBOLS } from './tagsymbols';
import type * as tagTypes from './tagsymbols';

type CachePhase = tagTypes.CachePhase;
type CacheShow = tagTypes.CacheShow;

/** The dies of a module that is off or not yet read: an empty cache. */
const EMPTY: simTypes.CacheView = {
  lines: 2048,
  ways: 2,
  sets: 1024,
  filled: 0,
  map: [],
  stats: { hits: 0, misses: 0, writes: 0 },
  recent: [],
};

/** How long an access takes to replay (ms); a miss waits for the memory sticks, so it is longer. */
const HIT_MS = 1500,
  MISS_MS = 2100;
const CUTS = [
  ['in', 0],
  ['read', 0.18],
  ['cmp', 0.42],
  ['move', 0.6],
] as const satisfies readonly (readonly [CachePhase, number])[];

const ACTIVE: Record<CachePhase, planTypes.HelperBlockKind[]> = {
  idle: [],
  in: ['addr'],
  read: ['addr', 'way0', 'way1'],
  cmp: ['cmp'],
  move: ['ctl', 'lru'],
};

export const tagSpec = {
  plan: TAG_PLAN,
  symbols: {
    addr: { color: 'alu', ...TAG_SYMBOLS.addr },
    way0: { color: 'ld', ...TAG_SYMBOLS.way0 },
    way1: { color: 'ld', ...TAG_SYMBOLS.way1 },
    cmp: { color: 'st', ...TAG_SYMBOLS.cmp },
    lru: { color: 'br', ...TAG_SYMBOLS.lru },
    ctl: { color: 'br', ...TAG_SYMBOLS.ctl },
  },
} as const;

/** The still dies of the module, each over its chip: the tag chip's, then the data chips'. */
export function cacheDies(T: Theme): { tag: DiePanel<CacheShow>; data: DataDie[] } {
  const lines = EMPTY.lines / 4;
  return {
    tag: new DiePanel<CacheShow>(T, tagSpec),
    data: Array.from({ length: 4 }, (_, index) => new DataDie(T, { index, lines })),
  };
}

/** What a data chip shows of the access `a`: its place and its words, `k` of the way through. */
const hitOf = (a: modcacheTypes.ModAccess, { at, k }: { at: number; k: number }): dataTypes.DataHit => ({
  at,
  words: a.kind === ModEvent.Hit ? 1 << ((a.addr >>> 2) & 3) : a.words,
  k,
  fills: a.kind !== ModEvent.Hit,
});

export class CacheModule implements moduleTypes.Module {
  readonly root = new Container();
  readonly side: number;
  private v: simTypes.CacheView = EMPTY;
  private readonly tag: DiePanel<CacheShow>;
  private readonly data: DataDie[];
  private readonly copper: ModuleCopper;
  private readonly replay = new Replay<modcacheTypes.ModAccess>((a) => (a.kind === ModEvent.Miss ? MISS_MS : HIT_MS));
  /** The phase last sent along the wires: a packet leaves once. */
  private sent = '';

  constructor(T: Theme, geo: geoTypes.HelperGeo) {
    const { tag, data } = cacheDies(T),
      [first, ...rest] = geo.chips;
    this.tag = tag;
    this.data = data;
    this.copper = new ModuleCopper(T, geo.nets);
    this.side = first?.die.w ?? 1;
    this.root.addChild(this.copper.root);
    if (first) {
      this.root.addChild(lay(tag.root, first.die, TAG_PLAN.die.w));
    }
    for (const [k, c] of rest.entries()) {
      const die = data[k];
      if (die) {
        this.root.addChild(lay(die.root, c.die, DATA_DIE.w));
      }
    }
  }

  feed(s: simTypes.HelperView | null): void {
    this.v = s?.kind === 'cache' ? s : EMPTY;
    this.replay.feed(s?.kind === 'cache' ? s.recent : null);
  }

  advance(ms: number): void {
    this.replay.advance(ms);
  }

  private show(): CacheShow {
    const at = this.replay.now;
    if (!at) {
      return { phase: 'idle', k: 0, a: null, v: this.v };
    }
    return { ...phaseAt<CachePhase>(at.t, CUTS), a: at.step, v: this.v };
  }

  frame(now: number, words: number): void {
    const s = this.show(),
      per = this.v.lines / this.data.length,
      place = s.a ? s.a.set * this.v.ways + s.a.way : -1,
      chip = Math.floor(place / per);
    this.fly(s, { now, chip });
    this.tag.frame(s, ACTIVE[s.phase], now);
    this.copper.frame(now);
    const share = this.v.map.length / this.data.length;
    for (const [k, die] of this.data.entries()) {
      die.use(this.v.map.slice(k * share, (k + 1) * share));
      die.hit(k === chip && s.phase === 'move' && s.a ? hitOf(s.a, { at: place % per, k: s.k }) : null);
    }
    for (const w of [...this.tag.words, ...this.data.flatMap((d) => d.words)]) {
      w.alpha = words;
      w.visible = words > 0.01;
    }
  }

  /** The packets of the phase the access has reached. */
  private fly(s: CacheShow, { now, chip }: { now: number; chip: number }): void {
    const key = s.a ? `${s.a.seq}:${s.phase}` : '';
    if (key === this.sent || !s.a) {
      this.sent = key;
      return;
    }
    this.sent = key;
    const { tag, copper } = this;
    if (s.phase === 'in') {
      copper.send('cpu', { back: true, t0: now, dur: 320, color: 'alu' });
    } else if (s.phase === 'read') {
      for (const way of ['way0', 'way1']) {
        tag.send({ link: `addr-${way}`, t0: now, dur: 260, color: 'alu' });
        tag.send({ link: `${way}-cmp`, t0: now + 240, dur: 260, color: 'ld' });
      }
    } else if (s.phase === 'cmp') {
      tag.send({ link: 'cmp-ctl', t0: now + 60, dur: 260, color: 'st' });
      tag.send({ link: 'lru-ctl', t0: now + 60, dur: 260, color: 'br' });
    } else {
      const hit = s.a.kind === ModEvent.Hit;
      copper.send(`sel${chip}`, { t0: now, dur: 260, color: 'br' });
      copper.send(`dat${chip}`, { back: !hit, t0: now + (hit ? 240 : 0), dur: 420, color: hit ? 'alu' : 'st' });
    }
  }
}
