// A seeded stream of random numbers that the room's builders draw from in their order: that order is the shape of the plants and the cloths' grain.
export class Stream {
  private drawn = 0;

  /** `seed`: where the stream stands. */
  constructor(public seed: number) {}

  /** The next number, 0 to 1. */
  readonly next = (): number => {
    this.drawn++;
    this.seed = (this.seed * 16_807) % 2_147_483_647;
    return this.seed / 2_147_483_647;
  };

  /**
   * `make`, whose sheets are painted once a page and kept: a later call draws as many numbers as the first one did, so what is built after it
   * stands as it would after a sheet painted again.
   */
  paced<A extends unknown[], T>(make: (...args: A) => T): (...args: A) => T {
    let count: number | null = null;
    return (...args) => {
      const from = this.drawn,
        out = make(...args);
      count ??= this.drawn - from;
      while (this.drawn - from < count) {
        this.next();
      }
      return out;
    };
  }
}
