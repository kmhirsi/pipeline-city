// The tag over a PC: its power button, its state in plain words, its programs per minute and the count of its warnings.
// It takes one machine's status and the world object to stand over, so it can be drawn once per machine.
import type { ComponentChildren, JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import { PortsTagButton } from '@/features/network/ui/PortsButton';
import { MachineName } from '../MachineName';
import type { PcStatus } from './pcStatus';
import { PowerRing } from './PowerRing';
import { tagPlace } from './statusPlace';
import * as follow from './useFollow';
import { useTurnOff } from './useTurnOff';

const RATE_TITLE = 'Programs per minute: how many programs finished in the last 60 seconds of game time';

interface PcTagProps {
  pc: PcStatus;
  /** The world id of the case it stands over. */
  anchor: string;
  /** The warnings show beside the case. */
  open: boolean;
  onWarnings: () => void;
  /** One more line under the others, from another overlay. The tag grows upward: it stays the same distance over the case. */
  note?: ComponentChildren;
}

/** The folded warnings: how many, red when one is bad. */
function WarningCount({ pc, open, onWarnings }: Pick<PcTagProps, 'pc' | 'open' | 'onWarnings'>) {
  const n = pc.warnings.length,
    bad = pc.warnings.some((w) => w.level === 'bad');
  return n > 0 ? (
    <button
      type="button"
      class={`st-count ${bad ? 'bad' : ''}`}
      aria-expanded={open}
      aria-label={`${n} warning${n === 1 ? '' : 's'}`}
      title={open ? 'Hide the warnings' : 'Show the warnings'}
      onClick={onWarnings}
    >
      <Icon name="warn" size={22} />
      {n}
    </button>
  ) : null;
}

export function PcTag({ pc, anchor, open, onWarnings, note = null }: PcTagProps): JSX.Element {
  const box = useRef<HTMLElement>(null);
  const place = useMemo<follow.Place>(
    () => (size, room) => {
      const at = follow.shownRect(anchor);
      return at ? tagPlace(at, size, room) : null;
    },
    [anchor],
  );
  follow.useFollow(box, place);
  const turnOff = useTurnOff(pc.powered);
  return (
    <section ref={box} class="st-at st-tag k-plate" data-tone={turnOff.asks ? 'bad' : pc.tone} aria-label={pc.name}>
      <PowerRing pc={pc} turnOff={turnOff} />
      <div class="st-state" title={pc.title}>
        <span class="st-lab">
          <MachineName id={pc.id} name={pc.name} />
        </span>
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays */}
        <span class="st-word" role="status">
          {turnOff.asks ? 'Turn off?' : pc.word}
        </span>
      </div>
      <div class="st-rate" title={RATE_TITLE}>
        <span class="st-lab">programs/min</span>
        <span class="st-num">
          <Icon name="program" size={21} />
          {pc.rate}
        </span>
      </div>
      <WarningCount pc={pc} open={open} onWarnings={onWarnings} />
      <PortsTagButton />
      {note !== null && <p class="st-note">{note}</p>}
    </section>
  );
}
