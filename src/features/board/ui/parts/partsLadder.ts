// Which parts the shop's ladder has for one place of the machine, and whether the part that is there may come out. Pure.
import { partActions, partCtx } from '@/features/economy/ui/shop/partCtx';
import { ladderFor } from '@/features/economy/ui/shop/pickerLadder';
import type { LadderStep, SelectedKind } from '@/features/economy/ui/shop/pickerTypes';
import type { DeviceSnap, Snapshot } from '@/worker/game/types';
import { atServer } from '../../sim/alerts/facts';
import type { PlaceRow } from './partsRows';

/** The kinds of part that go into a server while it runs. */
const LIVE: ReadonlySet<SelectedKind> = new Set<SelectedKind>(['storage', 'fan', 'psu']);

const CARDS: SelectedKind[] = ['gpu', 'npu', 'nic'];

/** The kinds of part that go into the place: a free card slot takes every card. */
const kindsAt = ({ kind, dev }: PlaceRow): SelectedKind[] => (dev === null && CARDS.includes(kind) ? CARDS : [kind]);

const nameless = (d: DeviceSnap): DeviceSnap => ({ ...d, spec: '' });

/** The shop's ladder as this one place sees it: the parts beside it do not count as "fitted". */
function rungsOf(s: Snapshot, kind: SelectedKind, id: string): LadderStep[] {
  const devices = s.devices.filter((d) => d.slot !== id).map((d) => (d.kind === kind ? nameless(d) : d));
  return ladderFor({ ...s, devices }, kind).filter((r) => r.state !== 'level' && r.state !== 'locked');
}

/** The parts of the ladder that may go in the place: a part that is there, and is well, is no choice. */
export function rungsFor(s: Snapshot, row: PlaceRow): LadderStep[] {
  const worn = row.notes.some((n) => n.tone !== '');
  return kindsAt(row)
    .flatMap((kind) => rungsOf(s, kind, row.id))
    .filter((r) => r.specId !== row.spec || worn);
}

/** Must the player switch the machine off for this place? A server that runs takes only drives, fans and supplies. (A PC goes off and on by itself.) */
export const needsOffFirst = (s: Snapshot, kind: SelectedKind): boolean => s.powered && atServer(s) && !LIVE.has(kind);

/** Why the part in the place must stay: the drive of the OS, or one with the files of clients. */
export function staysWhy(s: Snapshot, { dev, kind }: PlaceRow): string | null {
  if (!dev) {
    return null;
  }
  const out = partActions(partCtx(dev.slot, { ...s, powered: false }, kind)).find((x) => x.id === 'uninstall');
  return out?.why ?? out?.ask?.replace(/ Take it out\?$/u, '') ?? null;
}
