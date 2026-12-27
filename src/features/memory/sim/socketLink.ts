// The link between the two processors of a server (docs: features/cpu/SOCKETS.md). It carries one line at a time.

/** The addresses are dealt out to the sockets in turn, in blocks of 16K: the blocks the OS gives to its programs, so a block is near or far as a whole. */
export const HOME_SHIFT = 14;

/** What the link carries: a line that was read from the other socket's sticks, or the order to drop one. */
export const Crossing = { Line: 0, Drop: 1 } as const;

export interface LinkSettings {
  /** Cycles a far access waits for the way there and back, on top of what the other socket's sticks cost. */
  latency: number;
  /** Cycles a line keeps the link busy. */
  lineCycles: number;
  /** The sockets that have memory sticks: one alone is the home of every address. */
  homes: readonly number[];
}

/** What the link carried, and the first cycle it is free. */
export class SocketLink {
  /** Lines read over it, and orders to drop a line, by the socket that sent the request. */
  readonly lines: number[] = [0, 0];
  readonly drops: number[] = [0, 0];
  busyCycles = 0;
  private free = 0;

  constructor(readonly s: LinkSettings) {}

  reset(): void {
    this.lines.fill(0);
    this.drops.fill(0);
    this.busyCycles = 0;
    this.free = 0;
  }

  /** The socket whose sticks hold `addr`. */
  homeOf(addr: number): number {
    const { homes } = this.s;
    return homes[(addr >>> HOME_SHIFT) % homes.length] ?? 0;
  }

  /** A line asked for at `cycle` by socket `from`: the cycles it waits for its turn on the link. */
  carry(from: number, cycle: number): number {
    const start = Math.max(cycle, this.free);
    this.free = start + this.s.lineCycles;
    this.busyCycles += this.s.lineCycles;
    this.lines[from] = (this.lines[from] ?? 0) + 1;
    return start - cycle;
  }

  /** The order to drop a line goes with the next line: it is counted, and nobody waits for it. */
  drop(from: number): void {
    this.drops[from] = (this.drops[from] ?? 0) + 1;
  }
}
