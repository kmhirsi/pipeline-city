// Ticket #57: UI cues on toasts, panels, drag, tutorial typing and sliders. The typing and the sliders are silent, but for the volumes.
// The checks read the source files (a render test needs a DOM; the vitest environment is node).
// The silent notes are checked on the pure mapping (events.ts).
// @ts-expect-error -- no @types/node in this project: the import is untyped (tests only)
import * as fsMod from 'node:fs';
// @ts-expect-error -- no @types/node in this project: the import is untyped (tests only)
import * as urlMod from 'node:url';
import { assert, describe, expect, it, vi } from 'vitest';
import { HINTS } from '@/core/ui/logicHints';
import { watchPanelCues } from '@/core/ui/panelCues';
import { slideTo } from '@/core/ui/panels/settingsParts';
import { toasts } from '@/core/ui/toastState';
import { playCue } from './engine';
import { cueForNote } from './events';

vi.mock(import('./engine'), async (importOriginal) => ({
  ...(await importOriginal()),
  playCue: vi.fn<typeof playCue>(),
}));

interface NodeFs {
  readFileSync: (path: string, encoding: 'utf8') => string;
}

interface NodeUrl {
  fileURLToPath: (url: URL) => string;
}
const isNodeUrl = (mod: unknown): mod is NodeUrl => typeof mod === 'object' && mod !== null && 'fileURLToPath' in mod;
const isNodeFs = (mod: unknown): mod is NodeFs => typeof mod === 'object' && mod !== null && 'readFileSync' in mod;
assert(isNodeUrl(urlMod), 'node:url loads');
assert(isNodeFs(fsMod), 'node:fs loads');
const fs = fsMod;
const nodeUrl = urlMod;

const ROOT: string = nodeUrl.fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => fs.readFileSync(`${ROOT}${p}`, 'utf8');

/** The start index of each match of `re` in `code`. */
const indexesOf = (code: string, re: RegExp): number[] => [...code.matchAll(re)].map((m) => m.index ?? 0);

/** Opening tags `<tag ...>` of a source, scanning past `{...}` so an arrow `=>` in a handler does not end the tag. */
function openingTags(code: string, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${tag}(?=[\\s>])`, 'gu');
  for (let m = re.exec(code); m; m = re.exec(code)) {
    let depth = 0;
    let i = m.index;
    for (; i < code.length; i++) {
      const c = code[i];
      if (c === '{') {
        depth++;
      } else if (c === '}') {
        depth--;
      } else if (c === '>' && depth === 0 && code[i - 1] !== '=') {
        break;
      }
    }
    out.push(code.slice(m.index, i + 1));
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Toasts: only a toast of a true risk plays ui_warn, the refused-action notice plays ui_error.
// ---------------------------------------------------------------------------

describe('toasts', () => {
  it('a toast card names no cue: a click in it plays no warning, and its close button clicks', () => {
    const code = src('src/core/ui/panels/Toasts.tsx');
    const tag = openingTags(code, 'div').find((t) => t.includes('class="card toast"'));
    expect(tag).toBeDefined();
    expect(tag).not.toContain('data-cue');
    const close = openingTags(code, 'button').find((t) => t.includes('Dismiss hint'));
    expect(close).toContain('data-cue="ui_click"');
  });

  it('only the hints of a true risk ask for the warning sound', () => {
    const risks = Object.values(HINTS)
      .filter((h) => h.risk)
      .map((h) => h.id);
    expect(risks.toSorted()).toStrictEqual(['brownout', 'burnt', 'linkDown', 'overheat', 'spoolFull', 'trip']);
  });

  it('a toast sounds only when it warns of a true risk', () => {
    const stop = watchPanelCues();
    vi.mocked(playCue).mockClear();
    toasts.value = [{ id: 'queue', text: 'Keys are piling up.' }];
    expect(playCue).not.toHaveBeenCalled();
    toasts.value = [{ id: 'trip', text: 'The power supply tripped.', risk: true }];
    expect(playCue).toHaveBeenCalledExactlyOnceWith('ui_warn');
    stop();
  });

  it('the refused-action notice card carries data-cue="ui_error"', () => {
    const tag = openingTags(src('src/core/ui/panels/Toasts.tsx'), 'div').find((t) => t.includes('class="card notice"'));
    expect(tag).toBeDefined();
    expect(tag).toContain('data-cue="ui_error"');
  });

  it.each([
    ['net', 'download #07 failed: the machine did not answer'],
    ['sandbox', 'rules level set to 3 (Level 3)'],
  ])('a %s log note is silent: the screen shows it', (kind, text) => {
    expect(cueForNote({ kind, text })).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 2. Panels: each panel plays ui_panel_open when it opens and ui_panel_close when it closes.
// ---------------------------------------------------------------------------

const PANELS: [string, string][] = [
  ['Build flyout', 'src/features/board/ui/BuildMode.tsx'],
  ['machine list', 'src/features/board/ui/BuildMachine.tsx'],
  ['inventory', 'src/features/economy/ui/shop/Inventory.tsx'],
  ['Shop', 'src/features/economy/ui/shop/Shop.tsx'],
  ['Almanac', 'src/features/jobs/ui/AlmanacPanel.tsx'],
  ['Jobs', 'src/features/jobs/ui/window/JobsWindow.tsx'],
  ['OS', 'src/features/os/ui/OsPanel.tsx'],
  ['Paused menu', 'src/core/ui/panels/Paused.ts'],
];
// (the shelf's close button is in its head)
const CLOSABLE: [string, string][] = [
  ...PANELS.filter(([name]) => !['machine list', 'Paused menu', 'inventory'].includes(name)),
  ['inventory', 'src/features/economy/ui/shop/ShelfHead.tsx'],
];

describe('panels', () => {
  // (Paused.ts builds its tree with h(): the marker reads 'data-cue': 'ui_panel_open')
  it.each(PANELS)('the %s panel plays ui_panel_open', (_name, file) => {
    expect(src(file)).toMatch(/data-cue(?:="|': ')ui_panel_open/u);
  });

  it('the panel watcher plays ui_panel_open for the Build flyout flag (buildOpen)', () => {
    const code = src('src/core/ui/panelCues.ts');
    expect(code).toMatch(/PANELS: .* = \[[^\]]*\bbuildOpen\b[^\]]*\];/u);
    expect(code).toContain("playCue('ui_panel_open')");
  });

  // The machine list has no close X of its own: the Build flyout's X closes it. The Paused menu closes with Resume (ui_back).
  // A panel closes with its own X, or through the kit's `PanelHead` (`onClose`), whose X carries the cue (checked below).
  it.each(CLOSABLE)('the %s panel plays ui_panel_close', (_name, file) => {
    expect(src(file)).toMatch(/data-cue="ui_panel_close"|<PanelHead\b[^>]*\bonClose=/u);
  });

  it('the kit PanelHead close button plays ui_panel_close', () => {
    const tag = openingTags(src('src/core/ui/kit/Panel.tsx'), 'button').find((t) => t.includes('onClick={onClose}'));
    expect(tag).toContain('data-cue="ui_panel_close"');
  });
});

// ---------------------------------------------------------------------------
// 3. Drag: starting to drag a part plays ui_pickup.
// ---------------------------------------------------------------------------

describe('drag', () => {
  it('the part drag start plays ui_pickup', () => {
    const code = src('src/features/board/render/three/drag3d.ts');
    expect(code).toContain('ui_pickup');
    // Each place a part drag starts (dragging.value = { kind: 'part', ... }) must have the pickup cue close by.
    const starts = indexesOf(code, /dragging\.value = \{ kind: 'part'/gu);
    expect(starts.length).toBeGreaterThan(0);
    for (const at of starts) {
      const window = code.slice(Math.max(0, at - 300), at + 300);
      expect(window).toContain('ui_pickup');
    }
  });
});

// ---------------------------------------------------------------------------
// 4. The tutorial typing and the sliders are silent, but a volume slider plays a sample on each 5 % step.
// ---------------------------------------------------------------------------

describe('tutorial typing', () => {
  it('the typing plays nothing', () => {
    expect(src('src/features/tutorial/ui/TutorialCard.tsx')).not.toContain('playCue');
  });
});

const SLIDER_FILES: [string, string][] = [
  ['sandbox jobs', 'src/features/sandbox/ui/SandboxJobs.tsx'],
  ['trace panel', 'src/features/cpu/ui/TracePanel.tsx'],
  ['CPU clock and Memory clock pickers', 'src/features/economy/ui/shop/PickerCard.tsx'],
  ['OS spool and reserve sliders', 'src/features/os/ui/OsViews.tsx'],
];

describe('sliders', () => {
  // The Settings screen draws its sliders itself (UI size, render scale, brightness, the four volumes).
  it.each([
    ['vol-music', ['ui_value_change']],
    ['ui-size', []],
  ])('a move of %s over a step of 5 points plays %j', (key, cues) => {
    vi.mocked(playCue).mockClear();
    const set = vi.fn<(v: number) => void>();
    slideTo({ kind: 'slide', key, label: '', help: '', min: 0, max: 100, step: 5, value: 50, set }, 55);
    expect(set).toHaveBeenCalledWith(55);
    expect(vi.mocked(playCue).mock.calls.map(([id]) => id)).toStrictEqual(cues);
  });

  it.each(SLIDER_FILES)('every range slider in the %s is silent (data-cue="silent")', (_name, file) => {
    const tags = openingTags(src(file), 'input').filter((t) => t.includes('type="range"'));
    expect(tags.length).toBeGreaterThan(0);
    const bare = tags
      .filter((t) => !t.includes('data-cue="silent"'))
      .map((t) => t.replaceAll(/\s+/gu, ' ').slice(0, 90));
    expect(bare).toStrictEqual([]);
  });
});
