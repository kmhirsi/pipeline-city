// Inside the blocks of the cache module's tag chip (HELPER.md "What you see"): the drawing of each symbol and what it shows now. The address splits into tag, set
// and word; the set picks a row in both tag arrays; two comparators check the tags they held; the controller answers, or fetches the line.

import type { Rect } from '@/features/cpu/render/core/cpuplan';
import { ModEvent } from '../sim/modcache';
import type * as modcacheTypes from '../sim/modcache';
import type { CacheView } from '../sim/view';
import { across, down } from './helperpen';
import type * as penTypes from './helperpen';

export type CachePhase = 'idle' | 'in' | 'read' | 'cmp' | 'move';

/** What the module does now: an access on its way through, or none. */
export interface CacheShow {
  phase: CachePhase;
  k: number;
  a: modcacheTypes.ModAccess | null;
  v: CacheView;
}

const hex = (n: number, d: number): string => n.toString(16).toUpperCase().padStart(d, '0');

/** The line of an access, cut in its tag and its set. */
const tagOf = (v: CacheView, line: number): number => Math.floor(line / v.sets);

// ---- the address latch
const FIELDS = [
  { name: 'TAG', digits: 3 },
  { name: 'SET', digits: 3 },
  { name: 'WORD', digits: 1 },
] as const;

function addrGeom(a: Rect): { name: Rect; digits: Rect[] }[] {
  return down(a, FIELDS.length, 14).map((r, k) => ({
    name: { x: r.x, y: r.y, w: r.w, h: r.h * 0.34 },
    digits: across({ x: r.x, y: r.y + r.h * 0.38, w: r.w, h: r.h * 0.62 }, 3, 5).slice(0, FIELDS[k]?.digits),
  }));
}

function drawAddr({ a, lab, panel }: penTypes.Pen): void {
  for (const [k, f] of addrGeom(a).entries()) {
    lab({ x: f.name.x, y: f.name.y + f.name.h / 2 }, FIELDS[k]?.name ?? '', 16);
    for (const d of f.digits) {
      panel(d);
    }
  }
}

function liveAddr(a: Rect, { a: x, v, phase }: CacheShow): penTypes.Live {
  const out: penTypes.Live = { lit: [], texts: [] };
  if (!x) {
    return out;
  }
  const words = [hex(tagOf(v, x.addr >>> 4), 3), hex(x.set, 3), String((x.addr >>> 2) & 3)];
  for (const [k, f] of addrGeom(a).entries()) {
    for (const [i, rect] of f.digits.entries()) {
      out.lit.push({ rect, color: 'alu', a: phase === 'in' ? 0.55 : 0.25 });
      out.texts.push({ rect, text: words[k]?.charAt(i) ?? '', cap: 26 });
    }
  }
  return out;
}

// ---- a tag array: a window of eight sets, the row read out on the right
const SETS_SHOWN = 8;

function wayGeom(a: Rect): { rows: Rect[][]; read: Rect[] } {
  const grid = { x: a.x, y: a.y, w: a.w * 0.62, h: a.h };
  return {
    rows: down(grid, SETS_SHOWN, 3).map((r) => across(r, 13, 2)),
    read: across({ x: a.x + a.w * 0.68, y: a.y + a.h * 0.3, w: a.w * 0.32, h: a.h * 0.4 }, 3, 4),
  };
}

function drawWay({ a, tile, panel, lab, line }: penTypes.Pen): void {
  const q = wayGeom(a);
  for (const r of q.rows.flat()) {
    tile(r);
  }
  for (const r of q.read) {
    panel(r);
  }
  const [first] = q.read;
  if (first) {
    lab({ x: first.x, y: first.y - 14 }, 'tag read', 12);
    line(a.x + a.w * 0.63, first.y + first.h / 2, [first.x - 3, first.y + first.h / 2]);
  }
}

const liveWay =
  (way: 0 | 1) =>
  (a: Rect, { a: x, v, phase, k }: CacheShow): penTypes.Live => {
    const out: penTypes.Live = { lit: [], texts: [] };
    if (!x || phase === 'in' || phase === 'idle') {
      return out;
    }
    const q = wayGeom(a),
      held = x.held[way],
      filling = phase === 'move' && x.kind !== ModEvent.Hit && x.way === way,
      line = filling ? x.addr >>> 4 : held;
    for (const rect of q.rows[x.set % SETS_SHOWN] ?? []) {
      out.lit.push({ rect, color: filling ? 'st' : 'ld', a: phase === 'read' ? 0.3 + 0.5 * k : 0.6 });
    }
    const word = line < 0 ? '---' : hex(tagOf(v, line), 3);
    for (const [i, rect] of q.read.entries()) {
      out.lit.push({ rect, color: filling ? 'st' : 'ld', a: 0.25 });
      out.texts.push({ rect, text: word.charAt(i), cap: 24 });
    }
    return out;
  };

// ---- the comparators
function cmpGeom(a: Rect): { at: { x: number; y: number }; r: number; answer: Rect }[] {
  return down(a, 2, 10).map((r) => ({
    at: { x: r.x + r.w * 0.24, y: r.y + r.h / 2 },
    r: Math.min(r.h * 0.42, r.w * 0.17),
    answer: { x: r.x + r.w * 0.5, y: r.y + r.h * 0.2, w: r.w * 0.5, h: r.h * 0.6 },
  }));
}

function drawCmp({ a, circle, mid, panel, line }: penTypes.Pen): void {
  for (const c of cmpGeom(a)) {
    line(a.x, c.at.y, [c.at.x - c.r, c.at.y]);
    circle(c.at, c.r);
    mid({ x: c.at.x - c.r, y: c.at.y - c.r, w: 2 * c.r, h: 2 * c.r }, '=', c.r * 1.2);
    line(c.at.x + c.r, c.at.y, [c.answer.x, c.at.y]);
    panel(c.answer);
  }
}

function liveCmp(a: Rect, { a: x, phase }: CacheShow): penTypes.Live {
  const out: penTypes.Live = { lit: [], texts: [] };
  if (!x || (phase !== 'cmp' && phase !== 'move')) {
    return out;
  }
  for (const [way, c] of cmpGeom(a).entries()) {
    const same = x.held[way] === x.addr >>> 4;
    out.lit.push({ rect: c.answer, color: same ? 'st' : 'mute', a: same ? 0.75 : 0.3 });
    out.texts.push({ rect: c.answer, text: same ? 'SAME' : 'no', fit: 5, cap: 18 });
  }
  return out;
}

// ---- which way of a set was used last: the other one makes room
const lruGeom = (a: Rect): Rect[][] => down(a, 2, 4).map((r) => across(r, SETS_SHOWN, 4));

function drawLru({ a, tile }: penTypes.Pen): void {
  for (const r of lruGeom(a).flat()) {
    tile(r);
  }
}

function liveLru(a: Rect, { a: x, phase }: CacheShow): penTypes.Live {
  const rect = x ? lruGeom(a)[x.way]?.[x.set % SETS_SHOWN] : undefined;
  return { lit: rect && phase === 'move' ? [{ rect, color: 'br', a: 0.8 }] : [], texts: [] };
}

// ---- the controller
const STATES = ['READ', 'HIT', 'FILL', 'WRITE'] as const;

function ctlGeom(a: Rect): { states: Rect[]; rate: Rect; note: Rect } {
  const foot = 62;
  return {
    states: down({ ...a, h: a.h - foot - 12 }, STATES.length, 8),
    note: { x: a.x, y: a.y + a.h - foot, w: a.w, h: 26 },
    rate: { x: a.x, y: a.y + a.h - 26, w: a.w, h: 22 },
  };
}

function drawCtl({ a, panel, mid }: penTypes.Pen): void {
  const q = ctlGeom(a);
  for (const [k, r] of q.states.entries()) {
    panel(r);
    mid(r, STATES[k] ?? '', 17);
  }
  panel(q.rate);
}

/** The state of the controller an access is in: its place in `STATES`. */
function stateOf({ a: x, phase }: CacheShow): number {
  if (!x || phase === 'idle') {
    return -1;
  }
  if (phase !== 'move') {
    return 0;
  }
  return { [ModEvent.Hit]: 1, [ModEvent.Miss]: 2, [ModEvent.Write]: 3 }[x.kind];
}

function liveCtl(a: Rect, s: CacheShow): penTypes.Live {
  const q = ctlGeom(a),
    { hits, misses } = s.v.stats,
    share = hits + misses === 0 ? 0 : hits / (hits + misses),
    rect = q.states[stateOf(s)];
  return {
    lit: [
      ...(rect ? [{ rect, color: 'br' as const, a: 0.7 }] : []),
      { rect: { ...q.rate, w: q.rate.w * share }, color: 'st', a: 0.55 },
    ],
    texts: [{ rect: q.note, text: `${Math.round(100 * share)}% hits`, fit: 9, cap: 17 }],
  };
}

export const TAG_SYMBOLS = {
  addr: { draw: drawAddr, live: liveAddr },
  way0: { draw: drawWay, live: liveWay(0) },
  way1: { draw: drawWay, live: liveWay(1) },
  cmp: { draw: drawCmp, live: liveCmp },
  lru: { draw: drawLru, live: liveLru },
  ctl: { draw: drawCtl, live: liveCtl },
} as const;
