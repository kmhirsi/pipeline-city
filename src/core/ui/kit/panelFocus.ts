// The keyboard's place when a panel opens: the panel itself, so that the first Tab goes to its first button. When it shuts, the focus goes back.
let before: Element | null = null;

const goBack = (): void => {
  // (another panel can have the focus already: it opened in the same moment)
  if (document.activeElement === document.body && before instanceof HTMLElement && document.contains(before)) {
    before.focus({ preventScroll: true });
  }
};

/** The `ref` of a panel's head. Only a panel with `tabIndex={-1}` takes the focus. */
export function focusPanel(head: HTMLElement | null): void {
  if (!head) {
    // (after the panel has left the page)
    queueMicrotask(goBack);
    return;
  }
  const panel = head.closest<HTMLElement>('.k-drawer[tabindex], .k-win[tabindex]');
  before = panel ? document.activeElement : null;
  panel?.focus({ preventScroll: true });
}
