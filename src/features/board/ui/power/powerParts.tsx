// The two graphics of the Power tab: how full the supply is, and what the parts use.
import type { JSX } from 'preact';
import { Meter } from '@/core/ui/kit/Meter';
import { powerLevel } from '@/core/ui/logic';
import { fmtWatts } from '@/features/site/ui/roomWords';
import type { Snapshot } from '@/worker/game/game';
import type { Use } from './powerModel';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the tab
import './power.css';

export function Supply({ power }: { power: Snapshot['power'] }): JSX.Element {
  const { totalW, budgetW } = power;
  return (
    <section class="pw-supply">
      <h3>The power supply of this machine</h3>
      <Meter
        value={totalW}
        max={Math.max(budgetW, totalW, 1)}
        level={powerLevel(totalW, budgetW)}
        label="Power that the machine uses, of what its supply can give"
        text={`${totalW.toFixed(0)} of ${budgetW} watts`}
      />
      <p>
        <b>{fmtWatts(totalW)}</b> used of {fmtWatts(budgetW)}
      </p>
    </section>
  );
}

export function Uses({ uses }: { uses: readonly Use[] }): JSX.Element | null {
  const top = Math.max(1, ...uses.map((u) => u.watts));
  return uses.length === 0 ? null : (
    <section>
      <h3>What uses it</h3>
      <ul class="pw-uses">
        {uses.map((u) => (
          <li key={u.kind}>
            <span>{u.name}</span>
            <i>
              <u style={{ width: `${Math.round((u.watts / top) * 100)}%` }} />
            </i>
            <b>{fmtWatts(u.watts)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
