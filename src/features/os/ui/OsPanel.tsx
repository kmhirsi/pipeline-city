import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { dropDriveSet, makeDriveSet, setSpareBay } from '@/app/commands';
import { inView, nameInView, several } from '@/app/machinesView';
import { formatDrive, setDataReserve, setSpoolAlloc, snapshot } from '@/app/store';
import { PanelHead, PanelTabs } from '@/core/ui/kit/Panel';
import { closeOs, osOpen } from '@/core/ui/state';
import { resourceRows } from './osui';
import { OS_TABS, sampleHistory } from './ostabs';
import type * as ostabs from './ostabs';
import { OsBody } from './OsViews';
import type * as osviews from './OsViews';

// The game's OS window: a task-manager shell with a sidebar of sections. The pages themselves are `OsViews.tsx` (Build my PC's OS sheet draws the same ones); this file
// gives them the worker's snapshot and the store's actions.

/** The history of the graphs: kept while the window is closed, sampled only while it is open. */
const history: ostabs.OsHistory = new Map();
// (the graphs are of one machine)
inView.subscribe(() => {
  history.clear();
});

const actions: osviews.OsActions = {
  formatDrive: (id) => {
    formatDrive(id);
  },
  setSpoolAlloc,
  setDataReserve,
  bays: {
    make: (order) => {
      makeDriveSet(order);
    },
    drop: (id, confirm) => {
      dropDriveSet(id, confirm);
    },
    spare: (bay, on) => {
      setSpareBay(bay, on);
    },
  },
};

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

function OsHeader({ title, tab, setTab }: { title: string; tab: ostabs.OsTab; setTab: (t: ostabs.OsTab) => void }) {
  return (
    <>
      <PanelHead
        icon="screen"
        title={title}
        sub={`What runs on ${several.value ? nameInView.value : 'the machine'}, and what it uses`}
        closeLabel="Close OS window"
        onClose={closeOs}
      />
      <PanelTabs label="Operating system" tabs={OS_TABS} value={tab} onPick={setTab} />
    </>
  );
}

/** The OS window: a task-manager shell with a sidebar of sections. */
export function OsModal(): JSX.Element | null {
  const open = osOpen.value;
  const [tab, setTab] = useState<ostabs.OsTab>('monitor');
  const s = snapshot.value;
  useEscapeCloses(open);
  if (!open || !s) {
    return null;
  }
  sampleHistory(history, resourceRows(s));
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
        class="card almanac ospanel k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
        role="dialog"
        aria-modal="true"
        aria-label="Operating system"
      >
        <OsHeader title={s.os ? s.os.name : 'Operating system'} tab={tab} setTab={setTab} />
        <div class="os-body k-win-body">
          {!s.os && (
            <section>
              <div class="mute sub">No OS is installed. Buy one in the shop and install it on a drive.</div>
            </section>
          )}
          {s.os && <OsBody tab={tab} s={s} act={actions} history={history} />}
        </div>
      </div>
    </div>
  );
}
