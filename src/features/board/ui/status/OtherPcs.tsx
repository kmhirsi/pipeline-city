// The Status overlay's small plates (plates.ts): the machines that are not in view, a rack of them on one plate. A click shows the machine, or the page of the racks.
import type { JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { focusMachine, machinesView } from '@/app/machinesView';
import { caseOf } from '@/app/pcId';
import { Icon } from '@/core/ui/kit/Icons';
import { openLaptop } from '@/features/business/ui/laptopState';
import { platesOf } from './plates';
import type * as plates from './plates';
import { otherPlace, tagPlace } from './statusPlace';
import * as follow from './useFollow';

function OtherPlate({ p, index }: { p: plates.Plate; index: number }) {
  const box = useRef<HTMLButtonElement>(null);
  const place = useMemo<follow.Place>(
    () => (size, room) => {
      const at = follow.shownRect(caseOf(p.at)),
        tag = follow.placedBox('st-tag');
      // (while the room has no such case, the plate stands beside the tag)
      if (at) {
        return tagPlace(at, size, room);
      }
      return tag && otherPlace(tag, size, { ...room, index });
    },
    [p.at, index],
  );
  follow.useFollow(box, place);
  const { name, word, tone, machine } = p,
    n = p.warnings.length;
  return (
    <button
      ref={box}
      type="button"
      class="st-at st-other k-plate"
      data-tone={tone}
      data-cue="ui_click"
      title={machine === null ? `${name}: see every server on the laptop` : `Show ${name} (M)`}
      aria-label={`Show ${name}: ${word}`}
      onClick={() => {
        if (machine === null) {
          openLaptop('servers');
        } else {
          focusMachine(machine);
        }
      }}
    >
      <span class="st-state">
        <span class="st-lab">{name}</span>
        <span class="st-word">{word}</span>
      </span>
      {n > 0 && (
        <span class="st-warned" title={p.warnings.join('. ')}>
          <Icon name="warn" size={18} />
          {n}
        </span>
      )}
      <Icon name="next" size={18} class="st-go" />
    </button>
  );
}

/** Nothing with one machine. */
export function OtherPcs(): JSX.Element[] {
  const { inView, machines } = machinesView.value;
  return platesOf(machines, inView).map((p, i) => <OtherPlate key={p.key} p={p} index={i} />);
}
