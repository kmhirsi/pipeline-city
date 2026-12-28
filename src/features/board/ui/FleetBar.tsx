// The fleet strip, over the View ladder from the second machine on: the way round the machines, the one that needs the player, and the power button of them all.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { powerAll } from '@/app/commands';
import { machinesView, nextMachine, several } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import { fleetTarget } from '@/core/ui/logicFleet';
import type { MachineSummary } from '@/worker/protocol';
import { goOrFix } from './fleetGo';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the strip
import './fleetBar.css';

/** The question "Sure?" goes away by itself after this long. */
const ASK_MS = 4000;

const Step = ({ by }: { by: 1 | -1 }): JSX.Element => (
  <button
    type="button"
    class="fl-step"
    data-cue="ui_tab_switch"
    aria-label={by === 1 ? 'Next machine' : 'Machine before'}
    aria-keyshortcuts={by === 1 ? 'M' : 'Shift+M'}
    title={by === 1 ? 'Next machine (M)' : 'Machine before (Shift+M)'}
    onClick={() => {
      nextMachine(by);
    }}
  >
    <Icon name="next" size={16} class={by === 1 ? '' : 'fl-back'} />
  </button>
);

/** The machine that needs the player, or the slowest one. */
function Target(): JSX.Element | null {
  const t = fleetTarget.value;
  if (!t) {
    return null;
  }
  const trouble = t.kind === 'trouble',
    many = t.count > 1 ? `${t.count} need you` : 'Needs you';
  return (
    <button
      type="button"
      class={`fl-go ${t.kind}`}
      data-cue="ui_click"
      aria-keyshortcuts="T"
      title={`${t.name}: ${t.why}. Go to it (T)`}
      onClick={goOrFix}
    >
      <Icon name={trouble ? 'warn' : 'clock'} size={18} />
      <span class="fl-col">
        <span class="hs-lab">{trouble ? many : 'Slowest'}</span>
        <span class="fl-val">
          {t.name}
          <i>{t.why}</i>
        </span>
      </span>
    </button>
  );
}

/** Stop asks once more: one press must not send every client away. */
function Power({ machines }: { machines: readonly MachineSummary[] }): JSX.Element {
  const [asks, setAsks] = useState(false),
    on = machines.filter((m) => m.powered).length;
  useEffect(() => {
    const t = asks
      ? globalThis.setTimeout(() => {
          setAsks(false);
        }, ASK_MS)
      : undefined;
    return () => {
      globalThis.clearTimeout(t);
    };
  }, [asks]);
  return (
    <>
      {on < machines.length && (
        <button
          type="button"
          class="k-btn sm"
          data-cue="ui_click"
          title={`Start every machine that is off (${machines.length - on})`}
          onClick={() => {
            powerAll(true);
          }}
        >
          Start all
        </button>
      )}
      {on > 0 && (
        <button
          type="button"
          class={`k-btn sm ${asks ? 'fl-sure' : ''}`}
          data-cue="ui_click"
          title={`Turn off every machine that is on (${on})`}
          onClick={() => {
            if (asks) {
              powerAll(false);
            }
            setAsks(!asks);
          }}
        >
          {asks ? 'Sure?' : 'Stop all'}
        </button>
      )}
    </>
  );
}

/** Nothing with one machine. */
export function FleetBar(): JSX.Element | null {
  const { inView, machines } = machinesView.value;
  if (!several.value) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="hud-fleet k-plate" role="group" aria-label="Your machines">
      <Step by={-1} />
      <span class="fl-col fl-count">
        <span class="hs-lab">Machine</span>
        <span class="fl-val">
          {machines.findIndex((m) => m.id === inView) + 1} of {machines.length}
        </span>
      </span>
      <Step by={1} />
      <Target />
      <Power machines={machines} />
    </div>
  );
}
