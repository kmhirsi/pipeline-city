// The servers of a rack in the room, and the one in view (docs/render/rack.md "In the game").
import { snapshot } from '@/app/store';
import type { Gear } from '../rack/gearlist';
import type * as racklifeTypes from './racklife';
import type { RackId, Racks } from './racks';
import { serverInView } from './serverview';

/** The servers of a rack's list, from the foot up. */
export const serversOf = ({ lists }: Racks, id: RackId): Gear[] =>
  (lists[id] ?? []).filter((g) => g.kind === 'server').toSorted((a, b) => a.unit - b.unit);

/** The server in view and its snapshot; null: a PC is in view, or its rack does not stand yet. */
export function seenIn(racks: Racks): racklifeTypes.Seen | null {
  if (racks.lists.live) {
    return racks.lists.live();
  }
  const m = serverInView();
  if (!m?.rack) {
    return null;
  }
  const { id } = m.rack;
  if (id !== 'half' && id !== 'full') {
    return null; // (the room shows one rack of each kind)
  }
  const server = racks[id]?.servers[serversOf(racks, id).findIndex((g) => g.machine === m.id)];
  return server ? { server, s: snapshot.peek() } : null;
}
