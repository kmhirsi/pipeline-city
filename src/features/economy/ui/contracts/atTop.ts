/** A `ref` for the first part of the page: the lists and the choice of a drive take each other's place, and the new one begins at its top. */
export const atTop = (el: HTMLElement | null): void => {
  el?.closest('.k-win-body')?.scrollTo({ top: 0 });
};
