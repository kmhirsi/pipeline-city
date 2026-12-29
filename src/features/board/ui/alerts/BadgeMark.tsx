// The small mark of the alerts at one place: a sign, or how many there are.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import type { Alert } from '../../sim/alerts/types';
import { letThrough } from '../perf/throughPill';
import type { Badge } from './badgePlace';
import type { BadgePlacer } from './badgePlacer';

export interface BadgeProps {
  badge: Badge;
  /** Its alerts, the worst first. */
  own: readonly Alert[];
  placer: BadgePlacer;
  onPick: (a: Alert) => boolean;
}

export function BadgeMark({ badge, own, placer, onPick }: BadgeProps): JSX.Element {
  const box = useRef<HTMLButtonElement>(null),
    { key, level } = badge,
    [first] = own;
  useLayoutEffect(() => (box.current ? placer.hold(key, box.current) : undefined), [placer, key]);
  useEffect(() => (box.current ? letThrough(box.current) : undefined), []);
  const open = placer.open.value === key;
  const mouse = (to: string | null) => (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      placer.show(to);
    }
  };
  return (
    <button
      ref={box}
      type="button"
      class={`st-at al-badge ${level} ${own.length > 1 ? 'many' : ''}`}
      data-alert={first?.id}
      aria-label={own.map((a) => a.title).join(', ')}
      aria-expanded={open}
      onPointerEnter={mouse(key)}
      onPointerLeave={mouse(null)}
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible')) {
          placer.show(key);
        }
      }}
      onBlur={() => {
        placer.show(null);
      }}
      onClick={(e) => {
        // (a finger has no hover: its tap shows the words, and a tap on them picks)
        const words = own.length > 1 || !first || (e instanceof PointerEvent && e.pointerType === 'touch');
        placer.show(key);
        if (!words && onPick(first)) {
          placer.close();
        }
      }}
    >
      {own.length > 1 ? <b>{own.length}</b> : <Icon name="warn" size={17} />}
    </button>
  );
}
