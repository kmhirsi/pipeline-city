// The build challenges on the benchmark screen: what each asks for, what this machine has, and the marks that the player holds. Nothing here is needed to play.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { playCue } from '@/app/audio/engine';
import { Icon } from '@/core/ui/kit/Icons';
import { specSheet } from '@/features/board/sim/buildspecs';
import { fullDrawW } from '@/features/board/sim/compat';
import { getSpec } from '@/features/board/sim/specs';
import { CHALLENGES } from '@/features/sandbox/sim/challenges';
import type * as buildmode3d from '../render/three/buildmode3d';
import { buildMarks, earnMarks } from './heldMarks';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the row
import './heldMarks.css';

export function BuildMarks({ stage }: { stage: buildmode3d.BuildStage }): JSX.Element {
  const results = stage.bench.value,
    specs = stage.signals.parts.value.map((d) => d.spec),
    { boardTier, caseTier } = stage.signals.snapshot.peek(),
    drawW = stage.shown.value === 'machine' ? fullDrawW(stage.signals.board.peek()) : undefined,
    { budget: price, loadW } = specSheet({ boardTier, caseTier, specs, shown: stage.shown.value, drawW }),
    fans = specs.filter((id) => getSpec(id)?.kind === 'fan').length,
    machine = { results, price, loadW, fans };
  useEffect(() => {
    if (earnMarks(machine)) {
      playCue('level_up');
    }
    // (a mark comes with a result, not with a change of the machine: that empties the results)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results]);
  return (
    <section class="build-marks" aria-label="Challenges">
      <h3>
        Challenges <small>over the six Quick tasks</small>
      </h3>
      <ul>
        {CHALLENGES.map((c) => {
          const has = buildMarks.value.has(c.id);
          return (
            <li key={c.id} class={has ? 'has' : ''}>
              <Icon name={has ? 'check' : 'star'} size={15} />
              <b>{c.name}</b>
              <em>{c.read(machine)}</em>
              <span>{c.goal}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
