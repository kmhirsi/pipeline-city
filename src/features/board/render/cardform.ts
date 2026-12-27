// The form of an expansion card by its spec's `visual` key. Pure: the 2D layouts and the 3D models read it.

/** The card of 32 slow lanes: a low heatsink with no fan, and no power plug (docs/BRAND_CHOICE.md). */
export const isWing = (visual: string): boolean => visual === 'gpu-wing';

/** A card with no fan and no light of its own: a server's graphics or neural card, whose fins lie along the air of the server's fan wall (docs/SERVER_RACK.md), and the sparrow's slow one. */
export const isPassiveCard = (visual: string): boolean => /^[gn]pu-server/u.test(visual) || isWing(visual);

/** The memory of this card is stacked on the die's own package (HBM), not in chips beside it. */
export const hasStackedMemory = (visual: string): boolean => visual === 'gpu-server-2' || visual === 'npu-server-2';
