// What touches is one: union and find.
import { at } from './types';

/** Sets that grow together. */
export class Joined {
  readonly up: Int32Array;
  constructor(n: number) {
    this.up = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      this.up[i] = i;
    }
  }
  root(i: number): number {
    const { up } = this;
    let r = i;
    while (at(up, r) !== r) {
      up[r] = at(up, at(up, r));
      r = at(up, r);
    }
    return r;
  }
  join(a: number, b: number): void {
    this.up[this.root(a)] = this.root(b);
  }
}
