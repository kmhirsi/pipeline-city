// The view messages of one worker, put together again (`worker/viewSender.ts` sends only what has changed). A part that did not change stays the same object.
import type { FromSim, MachineSummary, Snapshot, ViewMessage } from '../worker/protocol';

type Full = Extract<FromSim, { type: 'snapshot' }>;

export class ViewReader {
  private snapshot: Partial<Snapshot> = {};
  private readonly accounts = new Map<number, MachineSummary>();
  private machines: MachineSummary[] = [];

  /** The whole message. The first one of a worker has every part. */
  read({ machine, parts, gone, machines, order }: ViewMessage): Full {
    const next: Partial<Snapshot> = { ...this.snapshot, ...parts };
    for (const key of gone) {
      Reflect.deleteProperty(next, key);
    }
    this.snapshot = next;
    for (const a of machines) {
      this.accounts.set(a.id, a);
    }
    if (order !== null || machines.length > 0) {
      const ids = order ?? this.machines.map((a) => a.id);
      this.machines = ids.flatMap((id) => this.accounts.get(id) ?? []);
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the first message has every part, the next ones what is new
    return { type: 'snapshot', machine, snapshot: next as Snapshot, machines: this.machines };
  }
}
