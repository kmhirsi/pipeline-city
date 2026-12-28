// Whose turn it is when the router shares all clients out (`sharing.ts`): one machine after the other. A machine that cannot take a client is passed over and
// does not save its turn up. A server gets as many turns as the PCs that it counts for (`clientShare.ts`). Pure.

/** A machine that takes the client, and how many turns it has in a round. */
export interface Taker {
  id: number;
  turns: number;
}

export class Turns {
  /** When each machine is next, on a clock that a turn moves on: a machine with two turns in a round moves half as far. */
  private readonly next = new Map<number, number>();
  private now = 0;

  /** The machine whose turn it is, out of those that take the client, or null. */
  pick(takers: readonly Taker[]): number | null {
    const [first] = takers.toSorted((a, b) => this.at(a.id) - this.at(b.id));
    return first?.id ?? null;
  }

  /** The machine has a client. */
  took({ id, turns }: Taker): void {
    this.now = this.at(id);
    this.next.set(id, this.now + 1 / turns);
  }

  private at(id: number): number {
    return Math.max(this.now, this.next.get(id) ?? 0);
  }
}
