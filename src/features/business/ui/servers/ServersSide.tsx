// The right side of the Servers page: what the player picked in the racks, or every server.

import type { JSX } from 'preact';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { AllServers } from './AllServers';
import { GearCard } from './GearCard';
import { ServerCard } from './ServerCard';
import * as model from './serversModel';
import { held } from './serversState';
import { SwitchCard } from './SwitchCard';

export function ServersSide({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  const h = held.value;
  const g =
    h && 'id' in h
      ? model
          .rackViews(s, machines)
          .flatMap((v) => v.gear)
          .find((x) => x.id === h.id)
      : undefined;
  if (g?.server) {
    return <ServerCard s={s} g={g} view={g.server} />;
  }
  if (g?.sw) {
    return <SwitchCard g={g} sw={g.sw} s={s} />;
  }
  return g ? <GearCard g={g} s={s} /> : <AllServers s={s} machines={machines} />;
}
