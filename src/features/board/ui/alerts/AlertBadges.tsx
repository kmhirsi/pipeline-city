// The marks of the alerts on the machine: a small badge at the part or the socket at fault, amber or red (docs/UI.md "Alert marks"). The game (with its Status
// overlay) and Build my PC draw the same component, each with its own scene and its own answer to a click.
import { effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';
import type { PerfScene } from '../perf/perfScene';
import { AlertRows } from './AlertRows';
import * as marks from './BadgeMark';
import type { Badge } from './badgePlace';
import { BadgePlacer } from './badgePlacer';

interface BadgesProps {
  /** The game's world or Build my PC's stage, as for the Performance overlay. */
  scene: PerfScene;
  alerts: readonly Alert[];
  /** The marks may show: nothing covers the world and the view is close enough. */
  on: boolean;
  /** A click on the mark or on its words. False: there is nothing to pick, so the words stay. */
  onPick: (a: Alert) => boolean;
}

/** The words of one badge: what is wrong, why, and what to do. */
function BadgeTip({ own, placer, onPick }: Omit<marks.BadgeProps, 'badge'>) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (box.current ? placer.holdTip(box.current) : undefined), [placer]);
  return (
    <div
      ref={box}
      class="st-at al-tip k-plate"
      onPointerEnter={() => {
        placer.show(placer.open.peek());
      }}
      onPointerLeave={() => {
        placer.show(null);
      }}
    >
      <AlertRows
        own={own}
        onPick={(a) => {
          if (onPick(a)) {
            placer.close();
          }
        }}
      />
    </div>
  );
}

/** The placer follows the camera and the alerts for as long as the marks show. */
function usePlacer({ scene, alerts, on }: BadgesProps): BadgePlacer {
  const placer = useMemo(() => new BadgePlacer(scene), [scene]),
    key = alerts.map((a) => `${alertId(a)} ${a.level}`).join('\n');
  useEffect(() => {
    if (!on) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- noImplicitReturns needs the value
      return undefined;
    }
    const stop = effect(() => {
      scene.moved();
      placer.update();
    });
    return () => {
      stop();
      placer.stop();
    };
  }, [on, scene, placer]);
  useEffect(() => {
    if (on) {
      placer.mark(alerts);
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the list is new with each snapshot: its key says when it changed
  }, [on, placer, key]);
  return placer;
}

/** A press beside the badge and its words closes them. */
function usePressAway(placer: BadgePlacer): void {
  useEffect(() => {
    const down = (e: PointerEvent): void => {
      if (!(e.target instanceof Element && e.target.closest('.al-badge, .al-tip'))) {
        placer.close();
      }
    };
    globalThis.addEventListener('pointerdown', down, true);
    return () => {
      globalThis.removeEventListener('pointerdown', down, true);
    };
  }, [placer]);
}

export function AlertBadges(props: BadgesProps): JSX.Element | null {
  const placer = usePlacer(props),
    { alerts, on, onPick } = props;
  usePressAway(placer);
  if (!on || placer.badges.value.length === 0) {
    return null;
  }
  const byId = new Map(alerts.map((a) => [alertId(a), a])),
    ownOf = (b: Badge) => b.ids.flatMap((id) => byId.get(id) ?? []),
    open = placer.badges.value.find((b) => b.key === placer.open.value);
  return (
    <div class="st-hud al-hud">
      {placer.badges.value.map((b) => (
        <marks.BadgeMark key={b.key} badge={b} own={ownOf(b)} placer={placer} onPick={onPick} />
      ))}
      {open && <BadgeTip key={open.key} own={ownOf(open)} placer={placer} onPick={onPick} />}
    </div>
  );
}
