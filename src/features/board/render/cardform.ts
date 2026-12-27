// The form of an expansion card by its spec's `visual` key. Pure: the 2D layouts and the 3D models read it.

/** A server's graphics or neural card: no fan and no light of its own, its fins lie along the air of the server's fan wall (docs/SERVER_RACK.md). */
export const isPassiveCard = (visual: string): boolean => /^[gn]pu-server/u.test(visual);

/** The memory of this card is stacked on the die's own package (HBM), not in chips beside it. */
export const hasStackedMemory = (visual: string): boolean => visual === 'gpu-server-2' || visual === 'npu-server-2';
