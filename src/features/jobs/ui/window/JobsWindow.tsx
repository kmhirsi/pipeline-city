// The Jobs window (docs/UI.md "The Jobs window"): where the jobs are now, from the door to the pay, with what holds them up; and the jobs that ended.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead, PanelTabs } from '@/core/ui/kit/Panel';
import { closeLog, logMachine, logOpen, logTab } from '@/core/ui/panels/logState';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { Now } from './Now';
import { Past } from './Past';
import { jobsHere } from './jobsHere';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window
import './jobsWindow.css';

const TABS = [
  { id: 'now', label: 'Now', icon: 'bolt' },
  { id: 'past', label: 'History', icon: 'clock' },
] as const;

/** The machines by name, or how many there are of each kind when the names do not fit. */
function namesOf(machines: readonly MachineSummary[]): string {
  if (machines.length <= 3) {
    return machines.map((m) => m.name).join(', ');
  }
  const servers = machines.filter((m) => m.kind === 'server').length,
    pcs = machines.length - servers;
  return [
    ...(pcs > 0 ? [`${pcs} ${pcs === 1 ? 'PC' : 'PCs'}`] : []),
    ...(servers > 0 ? [`${servers} ${servers === 1 ? 'server' : 'servers'}`] : []),
  ].join(' and ');
}

/** With several machines: all of them, or one. */
function MachinePick({ machines, only }: { machines: readonly MachineSummary[]; only: number | null }): JSX.Element {
  return (
    <select
      class="jw-pick"
      aria-label="Machine"
      value={only ?? ''}
      onChange={(e) => {
        const { value } = e.currentTarget;
        logMachine.value = value === '' ? null : Number(value);
      }}
    >
      <option value="">All machines</option>
      {machines.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

const onEscape = (ev: KeyboardEvent): void => {
  if (ev.key === 'Escape') {
    closeLog();
  }
};

function listenEscape(): () => void {
  globalThis.addEventListener('keydown', onEscape);
  return () => {
    globalThis.removeEventListener('keydown', onEscape);
  };
}

function Page({ s }: { s: Snapshot }): JSX.Element {
  const { machines } = machinesView.value,
    // (a machine that is sold leaves the choice)
    only = machines.length > 1 && machines.some((m) => m.id === logMachine.value) ? logMachine.value : null,
    on = machines.length > 1 ? `, on ${namesOf(machines)}` : '';
  return (
    <>
      <PanelHead
        icon="list"
        title="Jobs"
        sub={`${jobsHere(s)} here now, ${s.completed} done${on}`}
        closeLabel="Close job log"
        onClose={closeLog}
      >
        {machines.length > 1 && <MachinePick machines={machines} only={only} />}
      </PanelHead>
      <PanelTabs
        label="Jobs"
        tabs={TABS}
        value={logTab.value}
        onPick={(id) => {
          logTab.value = id;
        }}
      />
      <div class="k-win-body jw-body">
        {logTab.value === 'now' ? <Now s={s} scope={{ machines, only }} /> : <Past s={s} only={only} />}
      </div>
    </>
  );
}

export function JobsWindow(): JSX.Element | null {
  const open = logOpen.value,
    s = snapshot.value;
  useEffect(() => (open ? listenEscape() : undefined), [open]);
  if (!open || !s) {
    return null;
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the backdrop closes; Esc is the keyboard way
    <div
      class="modal-back k-win-back"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          closeLog();
        }
      }}
    >
      <div
        tabIndex={-1}
        class={`card joblog k-win k-plate lit${logTab.value === 'past' ? ' tall' : ''}`}
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label="Job log"
      >
        <Page s={s} />
      </div>
    </div>
  );
}
