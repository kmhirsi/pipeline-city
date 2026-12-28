// The skin of the in-game menus and the HUD, read in a real browser (ticket #72; docs/UI.md "Shell", docs/pipeline-city-nav-ui "Visual system").
//   - surfaces are flat: no glass (backdrop-filter), no text shadow and no drop shadow (a glow inside a lit frame and the cyan light of a lit
//     mark are the skin's own);
//   - corners are cut or square, not round: a radius of 4 px at the most on a chip, none on another filled box (a dot is a dot);
//   - a frame is a line: 1 px, and 2 px at the most under a key cap;
//   - a gradient draws a shape with sharp edges (a cut corner, a hatch, a dotted rule), is the cyan wash of a lit item, or is the neutral scrim
//     of a whole screen: none shades a box from one colour to another.
// The screens of one run, at the five sizes of #47: the HUD after Skip, Paused, and Settings, Controls and New game opened from Paused.
// Every visible element and its two pseudo elements are read with getComputedStyle; each breach is named, and the test fails on the list.
// Gated: it runs only with T44_BROWSER=1 (the rules themselves have plain tests, which always run). One game for all the tests. Pictures are
// looked at by hand (tools/shot.mjs).
import { describe, expect, it } from 'vitest';
import * as harness from './layout.harness';
import { eachPausedScreen, openPaused, resume } from './layout.paused';

/** The computed style of one element or pseudo element, in CSS px. */
interface Layer {
  name: string;
  cls: string;
  /** The widest side of its frame. */
  border: number;
  radius: number;
  colour: string;
  /** Not larger than a letter or two: a status dot, an icon. */
  dot: boolean;
  /** It covers the window. */
  whole: boolean;
  glass: string;
  boxShadow: string;
  textShadow: string;
  image: string;
}

/** Runs in the page: the style of every visible element and of its pseudo elements, each different one once. */
function layersOf(): Layer[] {
  const out = new Map<string, Layer>();
  // oxlint-disable-next-line unicorn/consistent-function-scoping, unicorn/prefer-number-coercion -- the page gets this function alone; a CSS length has a unit
  const px = (v: string): number => Number.parseFloat(v) || 0;
  const letter = px(getComputedStyle(document.documentElement).fontSize);
  for (const e of document.body.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    const own = getComputedStyle(e);
    if (own.display === 'none' || own.visibility === 'hidden' || r.width === 0 || r.height === 0) {
      continue;
    }
    const cls = e.getAttribute('class') ?? '';
    for (const part of ['', '::before', '::after']) {
      const cs = part === '' ? own : getComputedStyle(e, part);
      if (part !== '' && (cs.content === 'none' || cs.content === 'normal')) {
        continue;
      }
      const size = part === '' ? Math.max(r.width, r.height) : Math.max(px(cs.width), px(cs.height));
      const frames = ['top', 'right', 'bottom', 'left'].map((s) =>
        cs.getPropertyValue(`border-${s}-style`) === 'none' ? 0 : px(cs.getPropertyValue(`border-${s}-width`)),
      );
      const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map((c) =>
        px(cs.getPropertyValue(`border-${c}-radius`)),
      );
      const layer: Layer = {
        name: [e.tagName.toLowerCase(), ...cls.split(/\s+/u).filter(Boolean)].join('.').slice(0, 120) + part,
        cls,
        border: Math.max(...frames),
        radius: Math.max(...corners),
        colour: cs.backgroundColor,
        dot: size <= 1.2 * letter,
        whole: r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1,
        glass: cs.backdropFilter,
        boxShadow: cs.boxShadow,
        textShadow: cs.textShadow,
        image: cs.backgroundImage,
      };
      out.set(JSON.stringify(layer), layer);
    }
  }
  return [...out.values()];
}

/** The parts of a CSS list: "a(1, 2), b" gives "a(1, 2)" and "b". */
function partsOf(css: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const c of css) {
    depth += Number(c === '(') - Number(c === ')');
    if (c === ',' && depth === 0) {
      parts.push('');
    } else {
      parts[parts.length - 1] += c;
    }
  }
  return parts.map((p) => p.trim());
}

/** The channels of a computed colour, "rgb(1, 2, 3)" or "rgba(1, 2, 3, 0.5)". */
const channels = (colour: string): number[] => (colour.match(/[\d.]+/gu) ?? []).map(Number);
/** The skin's cyan (`--k-cyan`) at any strength, or nothing at all. */
const isLight = (colour: string): boolean => {
  const [r, g, b, a = 1] = channels(colour);
  return a === 0 || (r === 59 && g === 227 && b === 255);
};
/** Dark, and with no tint to speak of. */
const isShade = (colour: string): boolean => {
  const rgb = channels(colour).slice(0, 3);
  return Math.max(...rgb) <= 40 && Math.max(...rgb) - Math.min(...rgb) <= 8;
};

/** Whether each change of colour in a gradient is a sharp edge: the next stop is at the same place as the one before, or behind it. */
function drawsShape(stops: { colour: string; at: number }[]): boolean {
  return stops.every((stop, i) => {
    const before = stops[i - 1];
    return before === undefined || before.colour === stop.colour || stop.at <= before.at;
  });
}

/** Whether one background layer shades its box: a soft gradient that is no cyan wash, and no neutral scrim of the whole window. */
function shades(image: string, whole: boolean): boolean {
  const inside = /gradient\((?<args>.*)\)$/u.exec(image)?.groups?.['args'];
  if (inside === undefined) {
    return false;
  }
  const stops = partsOf(inside).flatMap((part) => {
    // (a place in %, or none, is no sharp edge: it cannot be compared with one in px)
    const stop = /^(?<colour>rgba?\([^)]*\))\s*(?:(?<at>-?[\d.]+)px)?/u.exec(part)?.groups;
    return stop?.['colour'] === undefined ? [] : [{ colour: stop['colour'], at: Number(stop['at'] ?? Number.NaN) }];
  });
  const wash = stops.every((s) => isLight(s.colour));
  const scrim = whole && stops.every((s) => isShade(s.colour));
  return !drawsShape(stops) && !wash && !scrim;
}

/** Whether a shadow falls on what is behind: not a glow inside the box, and not the cyan light of a lit mark. */
const falls = (shadow: string): boolean =>
  !shadow.includes('inset') && !isLight(/rgba?\([^)]*\)/u.exec(shadow)?.[0] ?? 'rgb(0, 0, 0)');

/** The breaches of the skin on one layer. */
function breaches(l: Layer): string[] {
  const classes = l.cls.split(/\s+/u);
  const chip = classes.includes('chip');
  const key = classes.includes('k-kbd');
  const filled = l.image !== 'none' || !/^(?:rgba\(.*, 0\)|color\(.* \/ 0\))$/u.test(l.colour);
  const round = chip ? l.radius > 4.01 : l.radius > 0 && filled && !l.dot;
  const rules: [broken: boolean, rule: string][] = [
    [l.border > (key ? 2.6 : 1.5), `a frame of ${l.border} px`],
    [round, `a radius of ${l.radius} px on ${l.colour}`],
    [l.glass !== 'none', `glass ${l.glass}`],
    [l.textShadow !== 'none', `a text shadow ${l.textShadow}`],
    [l.boxShadow !== 'none' && partsOf(l.boxShadow).some((shadow) => falls(shadow)), `a drop shadow ${l.boxShadow}`],
    [partsOf(l.image).some((image) => shades(image, l.whole)), `a gradient ${l.image}`],
  ];
  return rules.filter(([broken]) => broken).map(([, rule]) => `${l.name}: ${rule}`);
}

describe('the rules of the skin (ticket #72)', () => {
  const plain: Layer = {
    name: 'div',
    cls: '',
    border: 0,
    radius: 0,
    colour: 'rgb(8, 10, 15)',
    dot: false,
    whole: false,
    glass: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    image: 'none',
  };
  const count = (style: Partial<Layer>): number => breaches({ ...plain, ...style }).length;

  it.each([
    ['a flat box', {}],
    ['a frame line', { border: 1 }],
    ['a cut corner', { image: 'linear-gradient(315deg, rgba(130, 150, 195, 0.38) 6.9px, rgba(0, 0, 0, 0) 0px), none' }],
    [
      'a hatch',
      {
        image:
          'repeating-linear-gradient(135deg, rgb(9, 9, 9) 0px, rgb(9, 9, 9) 2px, rgba(0, 0, 0, 0) 2px, rgba(0, 0, 0, 0) 8px)',
      },
    ],
    ['the wash of a lit row', { image: 'linear-gradient(90deg, rgba(59, 227, 255, 0.15), rgba(59, 227, 255, 0) 78%)' }],
    [
      'the scrim of a screen',
      { whole: true, image: 'linear-gradient(90deg, rgba(3, 5, 9, 0.92) 0px, rgba(3, 5, 9, 0.6) 100%)' },
    ],
    ['a glow in a lit frame', { boxShadow: 'rgba(59, 227, 255, 0.07) 0px 0px 34px 0px inset' }],
    ['the light of a lit mark', { boxShadow: 'rgba(59, 227, 255, 0.55) 0px 0px 13px 0px' }],
  ])('%s is the skin', (_, style) => {
    expect(count(style)).toBe(0);
  });

  it.each([
    ['a thick frame', { border: 2 }],
    ['a round box', { radius: 3 }],
    ['a round chip', { cls: 'chip', radius: 8 }],
    ['glass', { glass: 'blur(18px)' }],
    ['a text shadow', { textShadow: 'rgb(0, 0, 0) 0px 2px 8px' }],
    [
      'a drop shadow',
      { boxShadow: 'rgba(59, 227, 255, 0.07) 0px 0px 9px 0px inset, rgba(0, 0, 0, 0.5) 0px 8px 24px 0px' },
    ],
    ['a shaded box', { image: 'none, linear-gradient(rgb(20, 24, 40), rgb(8, 10, 15))' }],
    [
      'a scrim on a part of the screen',
      { image: 'linear-gradient(90deg, rgba(3, 5, 9, 0.92) 0px, rgba(3, 5, 9, 0.6) 100%)' },
    ],
  ])('%s is a breach', (_, style) => {
    expect(count(style)).toBe(1);
  });
});

describe.skipIf(!harness.GATE)('in-game menus and HUD: the skin has no breaks (ticket #72)', () => {
  const stage = harness.useStage();
  const { page, errors } = harness.sharedPage(async () => stage.openGame({ w: 1920, h: 1080 }));

  it.each(harness.FIVE)(
    '$w x $h: HUD, Paused, Settings, Controls and New game in game have no breaks of the skin',
    async (vp) => {
      const p = page();
      const report: Record<string, string[]> = {};
      const check = async (screen: string): Promise<void> => {
        const layers = await p.evaluate(layersOf);
        report[screen] = layers.flatMap((l) => breaches(l));
      };
      await harness.resize(p, vp);
      await check('HUD');
      await openPaused(p);
      await check('Paused');
      await p.locator('.pl-menu.paused .pl-row', { hasText: /^Settings/u }).hover();
      await harness.settled(p);
      await check('Paused, a row under the pointer');
      await p.locator('.pl-menu.paused .pl-row', { hasText: /^Help/u }).click();
      await p.locator('.pl-menu.paused .pl-sub-item').first().hover();
      await harness.settled(p);
      await check('Paused, a list open');
      await p.locator('.pl-menu.paused .pl-row', { hasText: /^Help/u }).click();
      await eachPausedScreen(p, check);
      await resume(p);
      expect(errors(), 'page errors').toStrictEqual([]);
      expect(report, 'breaks of the skin, by screen').toStrictEqual({
        HUD: [],
        Paused: [],
        'Paused, a row under the pointer': [],
        'Paused, a list open': [],
        'Settings (in game)': [],
        Controls: [],
        'New game (in game)': [],
      });
    },
    harness.OPEN_MS,
  );
});
