// The server in view as it stands in its rack (docs/render/rack.md "In the game").
import { snapshot } from '@/app/store';
import type * as racklifeTypes from './racklife';
import type { Racks } from './racks';
import { serversIn } from './rackstand';
import type * as rackstandTypes from './rackstand';
import { serverInView } from './serverview';

/** The rack that the server in view stands in; null: a PC is in view, or that rack does not stand in the room yet. */
export function standInView({ stands }: Pick<Racks, 'stands'>): rackstandTypes.Standing | null {
  const id = serverInView()?.rack?.id;
  return id === undefined ? null : (stands.get(id) ?? null);
}

/** The server in view and its snapshot; null: a PC is in view, or its rack does not stand yet. */
export function seenIn(racks: Racks): racklifeTypes.Seen | null {
  if (racks.lists.live) {
    return racks.lists.live();
  }
  const s = standInView(racks),
    machine = serverInView()?.id,
    server = s?.rack.servers[serversIn(s).findIndex((g) => g.machine === machine)];
  return server ? { server, s: snapshot.peek() } : null;
}
