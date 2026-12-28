/** Presses on a tile's own button do not reach the tile: no drag starts, and the pick stays. */
export function keepFromTile(e: Event): void {
  e.stopPropagation();
}
