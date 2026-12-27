// The world id of the case of a PC that is not in view: the pointer finds it, its plate stands at it and the tooltip names it.
const CASE_AT = 'case@';

export const caseOf = (machine: number): string => `${CASE_AT}${machine}`;

/** The machine whose case an id stands for, or null. */
export const pcOf = (id: string | null): number | null =>
  id?.startsWith(CASE_AT) === true ? Number(id.slice(CASE_AT.length)) : null;
