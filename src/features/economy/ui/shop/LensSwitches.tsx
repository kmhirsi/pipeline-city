// The overlay switches of the dock (Power, Airflow, Network, Performance, Status: P, A, N, E, S).
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { statusOverlay, toggleStatusOverlay } from '@/app/statusOverlay';
import { netLensReady } from '@/features/network/render/netvis';
import { highlight } from '@/app/interaction';
import { Icon } from '@/core/ui/kit/Icons';

type IconId = Parameters<typeof Icon>[0]['name'];

interface LensItem {
  icon: IconId;
  label: string;
  name: string;
  title: string;
  /** The key that does the same (`world/keys.ts`). */
  cap: string;
  on: boolean;
  pulse?: boolean;
  hud: string;
  run: () => void;
}

/** One overlay switch: it dims the room and lights one thing (the key in its cap does the same). */
function LensSwitch({ icon, label, name, title, cap, on, pulse = false, hud, run }: LensItem): JSX.Element {
  return (
    <button
      type="button"
      class={`lensbtn ${on ? 'on' : ''} ${pulse && !on ? 'pulse' : ''}`}
      data-cue="ui_click"
      data-hud={hud}
      aria-pressed={on}
      aria-label={name}
      aria-keyshortcuts={cap}
      title={title}
      onClick={run}
    >
      <Icon name={icon} size={16} />
      <span class="lensbtn-lab">{label}</span>
      <kbd class="k-kbd s" aria-hidden="true">
        {cap}
      </kbd>
    </button>
  );
}

/** The power overlay: lights where power must be linked and where it flows. */
export function LensButton(): JSX.Element {
  return (
    <LensSwitch
      icon="bolt"
      label="Power"
      name="Power overlay"
      title="Power overlay (P): see where power must be plugged in and where it flows"
      cap="P"
      on={powerLens.value}
      pulse={highlight.value.includes('hud:lens')}
      hud="lens"
      run={() => {
        powerLens.value = !powerLens.value;
      }}
    />
  );
}

/** The airflow overlay: how hot each part is, what holds its heat back, and the air in the case. */
export function AirflowButton(): JSX.Element {
  return (
    <LensSwitch
      icon="wind"
      label="Airflow"
      name="Airflow overlay"
      title="Airflow overlay (A): how hot each part is, what holds its heat back, and the air in the case"
      cap="A"
      on={airflowLens.value}
      hud="airflow"
      run={() => {
        airflowLens.value = !airflowLens.value;
      }}
    />
  );
}

/** The performance overlay: how hard each part works, and which one slows the PC. It does not dim the room. */
export function PerformanceButton(): JSX.Element {
  return (
    <LensSwitch
      icon="stats"
      label="Performance"
      name="Performance overlay"
      title="Performance overlay (E): see how hard each part works, and which one slows the PC"
      cap="E"
      on={performanceLens.value}
      hud="performance"
      run={() => {
        performanceLens.value = !performanceLens.value;
      }}
    />
  );
}

/** The Status overlay: the tag over the PC and the list of the keys. It does not turn the others off, and waits while one of them is on. */
export function StatusButton(): JSX.Element {
  return (
    <LensSwitch
      icon="gauge"
      label="Status"
      name="Status overlay"
      title="Status overlay (S): what the PC does now, its programs per minute, its warnings and the keys that wait"
      cap="S"
      on={statusOverlay.value}
      hud="status"
      run={toggleStatusOverlay}
    />
  );
}

/** The network overlay (once there is a network to light): the path data takes, from the wall plate to the router and down the LAN lead. */
export function NetLensButton({ s }: { s: Snapshot }): JSX.Element | null {
  const on = networkLens.value;
  if (!on && !netLensReady(s)) {
    return null;
  }
  return (
    <LensSwitch
      icon="net"
      label="Network"
      name="Network overlay"
      title="Network overlay (N): see the path data takes, and which link is the slowest"
      cap="N"
      on={on}
      hud="netlens"
      run={() => {
        networkLens.value = !networkLens.value;
      }}
    />
  );
}
