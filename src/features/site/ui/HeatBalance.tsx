// Where the heat of the room goes: a bar with a part for each way out, and one for what stays. Then where the temperature goes from here.
import type { JSX } from 'preact';
import type { SnapClimate } from '../sim/snapTypes';
import { heatParts, trendOf } from './airModel';
import { Watts } from './Watts';

export function HeatBalance({ climate }: { climate: SnapClimate }): JSX.Element {
  const parts = heatParts(climate);
  return (
    <div class="rp-heat">
      <span class="rp-heat-in">
        Heat that comes in <Watts w={climate.heatW} />
      </span>
      <div class="rp-bar rp-ways" aria-hidden="true">
        {parts.map((p) => (
          <i key={p.id} class="rp-seg" data-way={p.id} style={{ width: `${(p.share * 100).toFixed(1)}%` }} />
        ))}
      </div>
      <ul class="rp-loads">
        {parts.map((p) => (
          <li key={p.id}>
            <i class="rp-key" data-way={p.id} aria-hidden="true" />
            <span class="rp-name">{p.name}</span>
            <Watts w={p.watts} />
          </li>
        ))}
      </ul>
      <p>{trendOf(climate)}</p>
    </div>
  );
}
