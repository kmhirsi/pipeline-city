// The elements of the Paused screen's spine: the rows, and the lists that the Files and Help rows open (Paused.ts).

import { h } from 'preact';
import { Icon } from '../kit/Icons';
import { RowIcon } from '../kit/Pipeline';
import type { Item } from './pausedItems';
import type { Branch, Row } from './pausedRows';

// The sound of each entry (`data-cue`, src/app/audio/uiCues.ts). Resume closes the screen like Back; the rest click. Screens that open play a transition after the click.
const ROW_CUE: Record<string, string> = { Resume: 'ui_back', 'Save now': 'ui_confirm', 'Main menu': 'ui_confirm' };
const ROW_NEXT: Record<string, string> = { Settings: 'ui_transition_in', 'Main menu': 'ui_transition_out' };
const SUB_NEXT: Record<string, string> = { 'New game': 'ui_transition_in', Controls: 'ui_transition_in' };

/** What the spine draws from: the focused group, the open list, and the handlers. */
export interface ViewCtx {
  readonly at: number;
  readonly branch: Branch | null;
  readonly hold: (g: number) => void;
  readonly items: (b: Branch) => Item[];
}

/** The toast of a manual save. */
export function savedToast(): ReturnType<typeof h> {
  const mark = h('b', null, h(Icon, { name: 'check', size: 16 }));
  const word = h('span', null, 'Saved');
  return h('div', { class: 'card toast menu-toast', role: 'status' }, mark, word);
}

const rowClass = (r: Row, chosen: boolean): string =>
  [
    'mm-btn pl-row',
    r.hero === true ? 'hero' : '',
    r.branch === undefined ? '' : 'pl-branch',
    r.apart === true ? 'apart' : '',
    chosen ? 'pl-chip' : '',
  ]
    .filter((c) => c !== '')
    .join(' ');

/** What a row that opens a list tells a screen reader: it has a list, and whether the list is open. */
const branchProps = (r: Row, open: boolean) =>
  r.branch === undefined ? {} : { 'aria-haspopup': 'menu', 'aria-expanded': open, 'aria-controls': `pl-${r.branch}` };

const isOpen = (r: Row, v: ViewCtx): boolean => r.branch !== undefined && v.branch === r.branch;

const rowEl = (r: Row, g: number, v: ViewCtx) =>
  h(
    'button',
    {
      key: r.label,
      type: 'button',
      class: rowClass(r, v.at === g),
      role: 'menuitem',
      'data-group': g,
      title: r.title,
      'data-cue': ROW_CUE[r.label] ?? 'ui_click',
      'data-cue-next': ROW_NEXT[r.label],
      ...branchProps(r, isOpen(r, v)),
      onPointerEnter: () => {
        v.hold(g);
      },
      onFocus: () => {
        v.hold(g);
      },
      onClick: r.run,
    },
    h(RowIcon, { name: r.icon }),
    h(
      'span',
      { class: 'pl-text' },
      h('span', { class: 'pl-label' }, r.label),
      r.meta === undefined ? null : h('span', { class: 'pl-meta-row' }, r.meta),
    ),
    r.key === undefined ? null : h('kbd', { class: 'k-kbd pl-key', 'aria-hidden': 'true' }, r.key),
    r.branch === undefined
      ? null
      : h('span', { class: 'pl-more', 'aria-hidden': 'true' }, h(Icon, { name: 'chev', size: 14 })),
  );

const subEl = (it: Item) =>
  h(
    'button',
    {
      key: it.label,
      type: 'button',
      class: `mm-btn pl-sub-item ${it.danger === true ? 'danger' : ''}`,
      role: 'menuitem',
      title: it.title,
      'data-cue': 'ui_click',
      'data-cue-next': SUB_NEXT[it.label],
      onClick: it.run,
    },
    h(Icon, { name: it.icon, size: 16 }),
    it.label,
  );

/** A row, and under it the list it opens (when it is open). */
function rowAndList(r: Row, g: number, v: ViewCtx) {
  const row = rowEl(r, g, v);
  if (r.branch === undefined || !isOpen(r, v)) {
    return [row];
  }
  const items = v.items(r.branch).map((it) => subEl(it));
  const list = h(
    'div',
    { key: `pl-${r.branch}`, class: 'pl-sub', id: `pl-${r.branch}`, role: 'group', 'aria-label': r.label },
    items,
  );
  return [row, list];
}

/** The spine: the six rows, each with its open list under it. */
export function spine(rows: Row[], v: ViewCtx): ReturnType<typeof h> {
  const rowEls = rows.flatMap((r, g) => rowAndList(r, g, v));
  return h('div', { class: 'pl-spine', role: 'menu', 'aria-label': 'Paused' }, rowEls);
}
