// The art's tiles that no view needs now (`artlod.ts`), kept for when one does again. A change between the board and the chip took the large
// drawings of the one down and drew them again on the way back: each is some 15 MB of texture, and the graphics driver holds the frame while it
// frees them and finds room for new ones. A computer with little memory keeps none.
import { roomy } from '@/app/graphicsTier';

/** The shelf holds so many pixels (with their smaller pictures, 5.3 bytes each: 340 MB). */
const SHELF_PX = 64e6;

interface Shelved {
  px: number;
  /** Frees the tile. */
  drop: () => void;
}

export class ArtShelf<K extends object> {
  /** The oldest first. */
  private readonly held = new Map<K, Shelved>();
  private px = 0;

  constructor(
    private readonly room = SHELF_PX,
    private readonly open = roomy,
  ) {}

  /** Keeps `tile`, and frees the oldest ones that have no room then (maybe `tile` itself). */
  put(tile: K, px: number, drop: () => void): void {
    this.held.set(tile, { px, drop });
    this.px += px;
    const room = this.open() ? this.room : 0;
    for (const [old, { drop: free }] of this.held) {
      if (this.px <= room) {
        return;
      }
      this.take(old);
      free();
    }
  }

  /** Takes `tile` from the shelf: false if it is not there. */
  take(tile: K): boolean {
    const was = this.held.get(tile);
    if (!was) {
      return false;
    }
    this.held.delete(tile);
    this.px -= was.px;
    return true;
  }
}
