import { moveFocus } from '../menuNav';

// The keys and the focus of the Main menu's spine. Keys: ↑ ↓ move between rows, Home and End go to the first and the last, Enter opens.

/** What the keys act on: the menu's element and the setter of the chosen group. */
export interface Spine {
  root: { current: HTMLDivElement | null };
  setAt: (g: number) => void;
}

// The enabled groups in order: each row is its own group.
const enabledIn = (root: Spine['root'], selector: string) => [
  ...(root.current?.querySelectorAll<HTMLElement>(`${selector}:not(:disabled)`) ?? []),
];
export const groupsIn = (root: Spine['root']): number[] => [
  ...new Set(enabledIn(root, '[data-group]').map((el) => Number(el.dataset['group']))),
];
export const focusGroup = (root: Spine['root'], g: number): void => {
  root.current?.querySelector<HTMLElement>(`[data-group="${g}"]`)?.focus();
};

// By shape, not `instanceof`: the node tests have no DOM classes.
const isHtml = (el: Element | null): el is HTMLElement => el !== null && 'dataset' in el;

/** An up or down arrow, Home or End on the menu. */
export function menuKey(spine: Spine, e: KeyboardEvent): void {
  const focused = document.activeElement;
  const active = isHtml(focused) ? focused : null;
  const gs = groupsIn(spine.root);
  const next = moveFocus(gs.length, gs.indexOf(Number(active?.dataset['group'])), e.key);
  const g = gs[next];
  if (g === undefined) {
    return;
  }
  e.preventDefault();
  spine.setAt(g);
  focusGroup(spine.root, g);
}
