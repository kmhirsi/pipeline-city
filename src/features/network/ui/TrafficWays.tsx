// The ways of the Traffic window: the router shares all clients, the load balancer does (once there is one to get), or the player splits the types by hand; and the suggested
// split of the last one.

import type { JSX } from 'preact';
import { setSharing, applySplit } from '@/app/commands';
import { machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { openApps } from '@/features/os/ui/apps/openApps';
import type { SnapBalancer } from '../sim/rackNetTypes';
import { proposed } from './balancerModel';
import { closePorts } from './portTableState';
import type { Advice, Way } from './trafficModel';

const WAYS = [
  {
    way: 'router',
    icon: 'spin',
    name: 'Share everything',
    text: 'Each client goes to the next machine in turn. A machine that cannot do a job is skipped.',
  },
  {
    way: 'balancer',
    icon: 'router',
    name: 'Load balancer',
    text: 'Each client goes to the machine that ends his job first.',
  },
  {
    way: 'hand',
    icon: 'sliders',
    name: 'Split by hand',
    text: 'You choose the machine for each type of client.',
  },
] as const;

/** Goes to the other way. The load balancer that runs nowhere yet: to the Apps tab, where the player gets it. */
function goWay(way: Way, b: SnapBalancer | null): void {
  if (way === 'balancer' && b?.machine === null) {
    closePorts();
    openApps(proposed(b, machinesView.value.machines));
    return;
  }
  if (way === 'hand') {
    setSharing(false);
  } else {
    setSharing(true, way === 'balancer');
  }
}

/** `b`: null while there is no load balancer to get. */
export function TrafficWays({ way, b }: { way: Way; b: SnapBalancer | null }): JSX.Element {
  const ways = WAYS.filter((w) => w.way !== 'balancer' || b !== null),
    price = b === null || b.owned ? '' : ` An app, $${b.price.toLocaleString('en-US')}.`;
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class={`tr-ways ${b === null ? '' : 'three'}`} role="radiogroup" aria-label="How the clients are shared">
      {ways.map((w) => (
        <button
          key={w.name}
          type="button"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a card with two lines: a radio input takes no text
          role="radio"
          class={`tr-way ${w.way === way ? 'on' : ''}`}
          data-cue="ui_tab_switch"
          aria-checked={w.way === way}
          onClick={() => {
            if (w.way !== way) {
              goWay(w.way, b);
            }
          }}
        >
          <Icon name={w.icon} size={20} />
          <b>{w.name}</b>
          <span>
            {w.text}
            {w.way === 'balancer' && price}
          </span>
        </button>
      ))}
    </div>
  );
}

export function SplitStrip({ advice: { text, done } }: { advice: Advice }): JSX.Element {
  return (
    <section class="tr-split" aria-label="Suggested split">
      <Icon name={done ? 'check' : 'bolt'} size={18} />
      <div>
        <b>Suggested split</b>
        <p>{text}</p>
      </div>
      {done ? (
        <span class="tr-done">In use</span>
      ) : (
        <button type="button" class="k-btn primary" data-cue="ui_click" onClick={applySplit}>
          Use it
        </button>
      )}
    </section>
  );
}
