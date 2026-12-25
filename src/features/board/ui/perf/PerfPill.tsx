// One part of the Performance overlay in short: a pill on the case (its number), a card on the board (its name, number and bar).
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import type { PerfItem } from './perfItems';
import type { PerfPlacer } from './perfPlacer';
import { resting } from './perfRest';
import { letThrough } from './throughPill';
import { useHeld } from './useHeld';

export interface PillProps {
  it: PerfItem;
  level: 'case' | 'board';
  placer: PerfPlacer;
  /** One step closer to the part. */
  closer: (it: PerfItem, from: 'case' | 'board') => void;
}

const said = (it: PerfItem): string =>
  [`${it.name}: ${it.num} ${it.unit}`.trim(), ...(it.why === null ? [] : ['slows the PC'])].join(', ');

/** What the pointer and the keyboard do on it: over it or on it the full card shows, a click goes closer. A tap shows the card and stays. */
function handlers({ it, level, placer, closer }: PillProps) {
  const show = (): void => {
    placer.tip.value = it.id;
  };
  const hide = (): void => {
    if (placer.tip.peek() === it.id) {
      placer.tip.value = null;
    }
  };
  return {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        show();
      }
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        hide();
      }
    },
    onFocus: (e: FocusEvent) => {
      if (e.target instanceof Element && e.target.matches(':focus-visible')) {
        show();
      }
    },
    onBlur: hide,
    onClick: (e: MouseEvent) => {
      if (e instanceof PointerEvent && e.pointerType === 'touch') {
        (placer.tip.peek() === it.id ? hide : show)();
      } else {
        closer(it, level);
      }
    },
  };
}

export function PerfPill(props: PillProps): JSX.Element {
  const { it, level, placer } = props,
    box = useRef<HTMLButtonElement>(null);
  useHeld(placer, `${level}|${it.id}`, box);
  useEffect(() => (box.current ? letThrough(box.current) : undefined), []);
  const look = `${it.why === null ? '' : 'slow'} ${it.bar === null ? 'rest' : ''}`,
    chip = resting(it);
  return (
    <>
      <Leader placer={placer} place={`line|${level}|${it.id}`} />
      <button
        ref={box}
        type="button"
        class={`st-at pf-pill k-plate ${chip ? 'chip' : `${level} ${look}`}`}
        data-part={it.id}
        aria-label={said(it)}
        // oxlint-disable-next-line react/jsx-props-no-spreading -- the handlers come from one helper
        {...handlers(props)}
      >
        {chip ? <Chip it={it} /> : <Tag it={it} card={level === 'board'} />}
      </button>
    </>
  );
}

/** A part that rests: its icon, and how many when it stands for several. */
function Chip({ it }: { it: PerfItem }) {
  return (
    <>
      <Icon name={it.icon} size={14} />
      {it.count > 1 && <span class="pf-count">{it.count}</span>}
    </>
  );
}

function Tag({ it, card }: { it: PerfItem; card: boolean }) {
  return (
    <>
      <Icon name={it.icon} size={card ? 18 : 19} />
      {(card || it.why !== null) && <span class="pf-name">{it.name}</span>}
      <span class="pf-num">{it.num}</span>
      {it.unit !== '' && <span class="pf-unit">{it.unit}</span>}
      {card && it.bar !== null && <Bar share={it.bar} />}
    </>
  );
}

/** The line from a tag to its part; the placer shows it when the tag stands away from the part. */
function Leader({ placer, place }: { placer: PerfPlacer; place: string }) {
  const line = useRef<HTMLElement>(null);
  useHeld(placer, place, line);
  return <i ref={line} class="st-at pf-line" aria-hidden="true" />;
}

export function Bar({ share }: { share: number }): JSX.Element {
  return (
    <span class="pf-bar" aria-hidden="true">
      <span style={{ transform: `scaleX(${share})` }} />
    </span>
  );
}
