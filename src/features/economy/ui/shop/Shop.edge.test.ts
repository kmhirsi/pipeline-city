// Shop restyle to Edge tabs (ticket #73; ADR 0001; SPEC §1 rules 5, 6, 7 and §4.11). The look is set in ui.css, so these checks read the
// declarations of every rule whose selector list names a Shop class (the shared glass rule included). Pixel checks are in
// src/app/layout.shop.browser.test.ts (gated by T44_BROWSER=1).
import { describe, expect, it, vi } from 'vitest';

/** The part of `node:fs` this test reads with (no @types/node in this project; tests only). */
interface NodeFs {
  readFileSync: (path: string, encoding: 'utf8') => string;
}

/** The part of `node:url` this test uses. */
interface NodeUrl {
  fileURLToPath: (url: URL) => string;
}

const fs = await vi.importActual<NodeFs>('node:fs');
const { fileURLToPath } = await vi.importActual<NodeUrl>('node:url');

const sheet = (name: string): string =>
  fs.readFileSync(fileURLToPath(new URL(`../../../../core/ui/${name}`, import.meta.url)), 'utf8');
// (Hud.tsx imports ui.css, then shell.css.) The Shop window is a `.k-win` plate, styled in shell.css.
const strip = (text: string): string => text.replaceAll(/\/\*[\s\S]*?\*\//gu, '');
const css: string = strip(sheet('ui.css'));
const shellCss: string = strip(sheet('shell.css'));

/** Every rule as [selectorList, declarations]; an `@media` wrapper is skipped, its inner rules are kept. */
const rulesOf = (text: string): [string, string][] =>
  [...text.matchAll(/(?<sel>[^{}]+)\{(?<body>[^{}]*)\}/gu)].map(([, sel = '', body = '']) => [sel.trim(), body]);

const SHOP = /(?:^|[\s,>+~])\.shop(?![\w-])|\.shop-[\w-]+/u;
/** The window plate and its scrim (shell.css): the Shop is a `.k-win`. Its inner parts (rail, detail) keep their own dividers. */
const WINDOW = /#hud \.k-win(?:-back)?(?![\w-])/u;
/** The rules that style the Shop: any selector in the list names a Shop class (ui.css), or the window plate (shell.css). */
const shopRules = [
  ...rulesOf(css).filter(([sel]) => sel.split(',').some((s) => SHOP.test(s))),
  ...rulesOf(shellCss).filter(([sel]) => sel.split(',').some((s) => WINDOW.test(s))),
];
const decls = (prop: RegExp): string[] =>
  shopRules.flatMap(([sel, body]) =>
    [...body.matchAll(/(?<name>[\w-]+)\s*:\s*(?<value>[^;]+)/gu)]
      .map(([, name = '', value = '']) => ({ name, value }))
      .filter((d) => prop.test(d.name))
      .map((d) => `${sel} { ${d.name}: ${d.value.trim()} }`),
  );

/** A radius declaration that is not a plain length of 4 px or less. */
function radiusOver4(d: string): boolean {
  const px = /:\s*(?<len>[\d.]+)(?:px)?\s*\}?$/u.exec(d);
  if (!px) {
    return true;
  }
  const [, len = ''] = px;
  return Number(len) > 4;
}

describe('Shop look: Edge tabs, no glass (ticket #73, SPEC §1 rules 5 to 7)', () => {
  it('the Shop has rules in the sheet', () => {
    expect(shopRules.length).toBeGreaterThan(0);
  });

  it('no box-shadow, text-shadow, backdrop-filter or glow on any Shop rule', () => {
    const glass = decls(/^(?:-webkit-)?(?:box-shadow|text-shadow|backdrop-filter|filter)$/u).filter(
      (d) => !/:\s*none\s*(?:\}|$)/u.test(d),
    );
    expect(glass).toStrictEqual([]);
  });

  it('no gradient on any Shop rule (the scrims and ramps in tokens.css are the only gradients)', () => {
    const grads = shopRules.filter(([, body]) => body.includes('gradient(')).map(([sel]) => sel);
    expect(grads).toStrictEqual([]);
  });

  it('no border on any Shop rule (a flat tab has none)', () => {
    const bordered = decls(/^border(?:-(?:top|right|bottom|left))?$/u).filter((d) => !/:\s*(?:0|none)\b/u.test(d));
    expect(bordered).toStrictEqual([]);
  });

  it('no radius on a Shop panel, tab or list (radius 4 px is for chips only)', () => {
    const big = decls(/^border-radius$/u)
      .filter((d) => radiusOver4(d))
      .filter((d) => !/\.shop-rail button\b/u.test(d));
    expect(big).toStrictEqual([]);
  });

  it('the Shop window fills with the neutral plate colour --k-plate-solid, not navy (SPEC rule 7)', () => {
    // the window itself (`#hud .k-win`), not its descendants: a bar's fill or a tint is a data colour, not the backing.
    // The plate draws its own fill from `--fill`; the box has no background.
    const panel = shopRules.filter(([sel]) => sel.split(',').some((s) => /^#hud \.k-win$/u.test(s.trim())));
    const fill = panel.flatMap(([, body]) =>
      [...body.matchAll(/--fill\s*:\s*(?<value>[^;]+)/gu)].map(([, value = '']) => value.trim()),
    );
    expect(fill.length).toBeGreaterThan(0);
    for (const v of fill) {
      expect(v, `Shop fill "${v}"`).toBe('var(--k-plate-solid)');
    }
  });
});
