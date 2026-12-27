// The parts of a board, sorted once by kind and by slot. A tick asks "which part is that" some hundred times for each machine, and the answer changes only when
// a part goes in or out, so it is kept. The list checks itself at each question: a board is plain data, and a load, a swap or a tool writes to it as it likes.
// What is not kept is the state of a part (`burnt`, `worn`, `clock`): read it from the part.

import type { Board, InstalledDevice } from './board';
import { getSpec } from './specs';
import type * as specsTypes from './specs';

interface Part {
  readonly dev: InstalledDevice;
  readonly spec: specsTypes.DeviceSpec;
}

export function deviceSpec(d: InstalledDevice): specsTypes.DeviceSpec {
  const s = getSpec(d.spec);
  if (!s) {
    throw new Error(`unknown device spec ${d.spec}`);
  }
  return s;
}

const NONE: readonly InstalledDevice[] = [];

class PartsList {
  /** Every part with its spec, in the order of the board. */
  readonly all: readonly Part[];
  private readonly slots: readonly string[];
  private readonly kinds = new Map<specsTypes.DeviceKind, InstalledDevice[]>();
  private readonly ordered = new Map<specsTypes.DeviceKind, readonly InstalledDevice[]>();
  private readonly bySlot = new Map<string, Part>();

  constructor(devices: readonly InstalledDevice[]) {
    this.all = devices.map((dev) => ({ dev, spec: deviceSpec(dev) }));
    this.slots = devices.map((d) => d.slot);
    for (const part of this.all) {
      const { dev, spec } = part,
        same = this.kinds.get(spec.kind);
      if (same) {
        same.push(dev);
      } else {
        this.kinds.set(spec.kind, [dev]);
      }
      if (!this.bySlot.has(dev.slot)) {
        this.bySlot.set(dev.slot, part);
      }
    }
  }

  /** These are still the parts of the list, each the same model in the same slot. */
  holds(devices: readonly InstalledDevice[]): boolean {
    const { all, slots } = this;
    if (devices.length !== all.length) {
      return false;
    }
    for (let i = 0; i < all.length; i++) {
      const d = devices[i],
        part = all[i];
      if (d === undefined || d !== part?.dev || d.spec !== part.spec.id || d.slot !== slots[i]) {
        return false;
      }
    }
    return true;
  }

  ofKind(kind: specsTypes.DeviceKind): readonly InstalledDevice[] {
    return this.kinds.get(kind) ?? NONE;
  }

  /** The parts of one kind in the order of their slots. */
  inSlotOrder(kind: specsTypes.DeviceKind): readonly InstalledDevice[] {
    const kept = this.ordered.get(kind);
    if (kept) {
      return kept;
    }
    const now = this.ofKind(kind).toSorted((a, b) => a.slot.localeCompare(b.slot));
    this.ordered.set(kind, now);
    return now;
  }

  /** The part in a slot. */
  at(slot: string): Part | undefined {
    return this.bySlot.get(slot);
  }
}

const known = new WeakMap<readonly InstalledDevice[], PartsList>();

/** The parts on the board now. */
export function partsOf({ devices }: Pick<Board, 'devices'>): PartsList {
  const kept = known.get(devices);
  if (kept?.holds(devices) === true) {
    return kept;
  }
  const now = new PartsList(devices);
  known.set(devices, now);
  return now;
}

/** The parts of one kind, burnt ones too, in the order of the board. */
export const findDevices = (board: Pick<Board, 'devices'>, kind: specsTypes.DeviceKind): readonly InstalledDevice[] =>
  partsOf(board).ofKind(kind);
