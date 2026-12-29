// What the player asks for in one go when a drive or an OS comes (../OS.md "Set up in one restart"). A place stands for the drive in it: the part may still lie
// in Parts. Plain data: the worker's message, the machine that waits and the save hold the same shape.
import type { SetKind } from '@/features/storage/sim/setDisk';

/** What a drive is for: files of contracts only, those and waiting jobs, or a hot spare of a server. */
type DriveUse = 'data' | 'shared' | 'spare';

const USES: ReadonlySet<unknown> = new Set<DriveUse>(['data', 'shared', 'spare']);

export interface SetUpOrder {
  /** The OS that goes on the drive in this place: one from Parts, or (null) the one that the machine has. */
  os?: { invId: string | null; slotId: string } | undefined;
  drives?: { slotId: string; use: DriveUse }[] | undefined;
  /** A drive set of a server. Its drives hold no files of clients, or the set takes them over. */
  set?: { kind: SetKind; bays: string[] } | undefined;
}

/** A part to buy first, for a place. */
export interface SetUpBuy {
  id: string;
  slotId: string;
}

/** A part that goes in with the order: one from Parts. */
export interface SetUpPart {
  invId: string;
  slotId: string;
}

export interface SetUpAsk {
  order: SetUpOrder;
  parts?: SetUpPart[] | undefined;
  buy?: SetUpBuy[] | undefined;
  /** Do not wait for the job at work. */
  now?: boolean | undefined;
}

const isObj = (x: unknown): x is Readonly<Record<string, unknown>> => typeof x === 'object' && x !== null;

const isDrive = (x: unknown): boolean => isObj(x) && typeof x['slotId'] === 'string' && USES.has(x['use']);

/** Is this value of a save an order? */
export function isSetUp(x: unknown): x is SetUpOrder {
  if (!isObj(x)) {
    return false;
  }
  const { os, drives, set } = x;
  return (
    (os === undefined ||
      (isObj(os) && typeof os['slotId'] === 'string' && (os['invId'] === null || typeof os['invId'] === 'string'))) &&
    (drives === undefined || (Array.isArray(drives) && drives.every((d) => isDrive(d)))) &&
    (set === undefined ||
      (isObj(set) &&
        (set['kind'] === 'mirror' || set['kind'] === 'parity') &&
        Array.isArray(set['bays']) &&
        set['bays'].every((b) => typeof b === 'string')))
  );
}

/** Two orders for one machine become one: the later one says what each drive is for, and where the OS goes. */
export function joined(was: SetUpOrder | null, now: SetUpOrder): SetUpOrder {
  const named = new Set([...(now.drives ?? []).map((d) => d.slotId), ...(now.os ? [now.os.slotId] : [])]),
    drives = [...(was?.drives ?? []).filter((d) => !named.has(d.slotId)), ...(now.drives ?? [])],
    os = now.os ?? (was?.os && !named.has(was.os.slotId) ? was.os : undefined),
    set = now.set ?? (was?.set?.bays.some((b) => named.has(b)) === true ? undefined : was?.set);
  return { ...(os && { os }), ...(drives.length > 0 && { drives }), ...(set && { set }) };
}

/** The order without what it says about a part that stays out (`invId` lies in Parts, for `slotId`), or null when nothing is left. */
export function without(
  order: SetUpOrder | null,
  part: { invId: string; slotId?: string | undefined },
): SetUpOrder | null {
  if (order === null) {
    return null;
  }
  const os = order.os?.invId === part.invId || order.os?.slotId === part.slotId ? undefined : order.os,
    drives = (order.drives ?? []).filter((d) => d.slotId !== part.slotId),
    set = order.set?.bays.some((b) => b === part.slotId) === true ? undefined : order.set;
  return os || drives.length > 0 || set
    ? { ...(os && { os }), ...(drives.length > 0 && { drives }), ...(set && { set }) }
    : null;
}
