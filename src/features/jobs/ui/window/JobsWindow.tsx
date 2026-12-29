// The Jobs window (docs/UI.md "The Jobs window"): where the jobs are now, from the door to the pay, with what holds them up; the contracts; and the jobs that ended.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { snapshot } from '@/app/store';
import { PanelHead } from '@/core/ui/kit/Panel';
import { closeLog, logOpen, logTab } from '@/core/ui/panels/logState';
import { JobsPage } from './JobsPage';
import { MachinePick } from './MachinePick';
import { subOf } from './scope';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the window
import './jobsWindow.css';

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
        <PanelHead icon="list" title="Jobs" sub={subOf(s)} closeLabel="Close job log" onClose={closeLog}>
          <MachinePick />
        </PanelHead>
        <JobsPage s={s} />
      </div>
    </div>
  );
}
