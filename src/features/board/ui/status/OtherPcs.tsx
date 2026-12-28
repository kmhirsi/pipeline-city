// The Status overlay's small plates: one for each machine that is not in view. A click shows that machine.
import type { JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { focusMachine, machinesView } from '@/app/machinesView';
import { caseOf } from '@/app/pcId';
import { Icon } from '@/core/ui/kit/Icons';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';
import { otherPlace, tagPlace } from './statusPlace';
import * as follow from './useFollow';

function OtherPc({ m, index }: { m: MachineSummary; index: number }) {
  const box = useRef<HTMLButtonElement>(null);
  const place = useMemo<follow.Place>(
    () => (size, room) => {
      const at = follow.shownRect(caseOf(m.id)),
        tag = follow.placedBox('st-tag');
      // (while the room has no such case, the plate stands beside the tag)
      if (at) {
        return tagPlace(at, size, room);
      }
      return tag && otherPlace(tag, size, { ...room, index, card: follow.guideBox() });
    },
    [m.id, index],
  );
  follow.useFollow(box, place);
  const { word, tone } = machineWord(m),
    n = m.warnings.length;
  return (
    <button
      ref={box}
      type="button"
      class="st-at st-other k-plate"
      data-tone={tone}
      data-cue="ui_click"
      title={`Show ${m.name} (M)`}
      aria-label={`Show ${m.name}: ${word}`}
      onClick={() => {
        focusMachine(m.id);
      }}
    >
      <span class="st-state">
        <span class="st-lab">{m.name}</span>
        <span class="st-word">{word}</span>
      </span>
      {n > 0 && (
        <span class="st-warned" title={m.warnings.map((w) => w.text).join('. ')}>
          <Icon name="warn" size={18} />
          {n}
        </span>
      )}
      <Icon name="next" size={18} class="st-go" />
    </button>
  );
}

/** Nothing with one machine. A server has no plate: it is seen, and clicked, in its rack. A PC that waits in Parts is not in the room. */
export function OtherPcs(): JSX.Element[] {
  const { inView, machines } = machinesView.value;
  return machines
    .filter((m) => m.id !== inView && m.kind === 'pc' && m.place !== null)
    .map((m, i) => <OtherPc key={m.id} m={m} index={i} />);
}
