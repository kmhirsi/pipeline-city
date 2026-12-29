import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { nameInView, several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead, PanelTabs } from '@/core/ui/kit/Panel';
import { closeOs, osOpen } from '@/core/ui/state';
import { AppsTab } from './apps/AppsTab';
import { actions, sampled } from './osLive';
import { OS_TABS, osTab } from './ostabs';
import type * as ostabs from './ostabs';
import { OsBody } from './OsViews';

// The game's OS window: a task-manager shell with a sidebar of sections. The pages themselves are `OsViews.tsx` (Build my PC's OS sheet draws the same ones); this file
// gives them the worker's snapshot, and `osLive.ts` the store's actions and the history. The Apps tab is `apps/AppsTab.tsx`.

/** Escape closes the window while it is open. */
function useEscapeCloses(open: boolean) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        closeOs();
      }
    };
    if (open) {
      globalThis.addEventListener('keydown', onKey);
    }
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [open]);
}

interface HeaderProps {
  title: string;
  tab: ostabs.OsTab;
  /** With no system there is nothing on the pages. */
  pages: boolean;
}

const setTab = (tab: ostabs.OsTab): void => {
  osTab.value = tab;
};

function OsHeader({ title, tab, pages }: HeaderProps) {
  return (
    <>
      <PanelHead
        icon="screen"
        title={title}
        sub={`What runs on ${several.value ? nameInView.value : 'the machine'}, and what it uses`}
        closeLabel="Close OS window"
        onClose={closeOs}
      />
      {pages && <PanelTabs label="Operating system" tabs={OS_TABS} value={tab} onPick={setTab} />}
    </>
  );
}

/** The OS window: a task-manager shell with a sidebar of sections. */
export function OsModal(): JSX.Element | null {
  const open = osOpen.value;
  const tab = osTab.value;
  const s = snapshot.value;
  useEscapeCloses(open);
  if (!open || !s) {
    return null;
  }
  const history = sampled(s);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a mouse shortcut only; Escape and the close button give the keyboard the same move
    <div
      class="modal-back almanac-back k-win-back"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          closeOs();
        }
      }}
    >
      <div
        tabIndex={-1}
        class="card almanac ospanel k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
        role="dialog"
        aria-modal="true"
        aria-label="Operating system"
      >
        <OsHeader title={s.os ? s.os.name : 'Operating system'} tab={tab} pages={s.os !== null} />
        <div class="os-body k-win-body">
          {tab === 'apps' && s.os ? (
            <AppsTab s={s} />
          ) : (
            <OsBody tab={tab === 'apps' ? 'monitor' : tab} s={s} act={actions} history={history} />
          )}
        </div>
      </div>
    </div>
  );
}
