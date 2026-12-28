// The cheapest of many first: a binary heap (`simplify.ts`).
import { at } from './types';

/** The edges by cost: a binary heap of edge numbers. */
export class Heap {
  private readonly items: number[] = [];
  private readonly keys: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, key: number): void {
    const { items, keys } = this;
    let i = items.length;
    items.push(item);
    keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (at(keys, p) <= key) {
        break;
      }
      items[i] = at(items, p);
      keys[i] = at(keys, p);
      i = p;
    }
    items[i] = item;
    keys[i] = key;
  }
  pop(): { item: number; key: number } {
    const { items, keys } = this,
      out = { item: at(items, 0), key: at(keys, 0) },
      item = items.pop() ?? 0,
      key = keys.pop() ?? 0,
      n = items.length;
    let i = 0;
    for (let c = 1; c < n; c = 2 * i + 1) {
      if (c + 1 < n && at(keys, c + 1) < at(keys, c)) {
        c++;
      }
      if (at(keys, c) >= key) {
        break;
      }
      items[i] = at(items, c);
      keys[i] = at(keys, c);
      i = c;
    }
    if (n > 0) {
      items[i] = item;
      keys[i] = key;
    }
    return out;
  }
}
