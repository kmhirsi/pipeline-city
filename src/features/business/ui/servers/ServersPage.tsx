// The laptop's Servers page: the racks as a picture at the left with the shelf of new gear under it, and at the right what the player picked there, or all servers.

// oxlint-disable-next-line import/no-unassigned-import -- the styles of the page
import './servers.css';
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { Hint } from '../LaptopFrame';
import { Say } from '../parts';
import * as model from './serversModel';
import { NoRack, ServersRoom } from './ServersRoom';
import { ServersSide } from './ServersSide';
import { letGo } from './serversState';

export function ServersPage(): JSX.Element | null {
  const s = snapshot.value,
    { machines } = machinesView.value;
  useEffect(() => letGo, []);
  if (!s) {
    return null;
  }
  return (
    <main class="lap-app">
      <Say fact={model.serversFact(s, machines)} />
      <Hint app="servers" />
      {s.site.racks.length > 0 ? (
        <div class="sv">
          <ServersRoom s={s} machines={machines} />
          <aside class="sv-side">
            <ServersSide s={s} machines={machines} />
          </aside>
        </div>
      ) : (
        <NoRack />
      )}
    </main>
  );
}
