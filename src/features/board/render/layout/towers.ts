// Which looks of a CPU cooler are a tower: a stack of fins with a fan on each end. They fill the same space, so the board, the air and the motions treat them alike.

/** The look of the tortoise's cooler: two towers with a gap between them. */
export const TWIN = 'cooler-twin';

export const isTower = (visual: string | undefined): boolean => visual === 'cooler-tower' || visual === TWIN;
