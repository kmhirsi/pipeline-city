// How the load balancer picks a machine: the least busy one, or one after the other.

import type { JSX } from 'preact';
import { setBalancing } from '@/app/commands';
import type * as rackNet from '../sim/rackNetTypes';
import { HOW } from './balancerModel';

export function BalancerWays({ b }: { b: rackNet.SnapBalancer }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <span class="k-seg" role="radiogroup" aria-label="How it shares">
      {HOW.map(({ how, name, text }) => (
        <button
          key={how}
          type="button"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the kit's segment is a button
          role="radio"
          class={b.how === how ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-checked={b.how === how}
          title={text}
          onClick={() => {
            setBalancing(how);
          }}
        >
          {name}
        </button>
      ))}
    </span>
  );
}
