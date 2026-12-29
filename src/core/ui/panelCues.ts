// Panel open sounds (ticket #57): one watcher on the open flags of the panels. An open flag going true plays ui_panel_open.
// Each panel root carries data-cue="ui_panel_open" as a marker; the listener plays nothing for it (uiCues.ts).
// Closing plays nothing here: each close button carries data-cue="ui_panel_close" and plays on its own click.
// The in-game menu is not here: the director plays its open cue when the menu holds the clock (director.ts).
import * as signals from '@preact/signals';
import { playCue } from '@/app/audio/engine';
import { almanacOpen } from '@/features/jobs/ui/almanacState';
import { logOpen } from './panels/logState';
import { visibleToasts } from './panels/toastsShown';
import * as state from './state';

const PANELS: readonly signals.Signal<boolean>[] = [
  state.inventoryOpen,
  state.shopOpen,
  almanacOpen,
  logOpen,
  state.osOpen,
  state.portsOpen,
  state.copyOpen,
  state.newPcOpen,
  state.sellOpen,
  state.roomPowerOpen,
  state.laptopOpen,
  state.buildOpen,
];

/** Watches the panel flags. Returns a function that stops the watch. The first value of each flag plays nothing. */
export function watchPanelCues(): () => void {
  const stops = PANELS.map((flag) => {
    let first = true;
    return signals.effect(() => {
      const open = flag.value;
      if (first) {
        first = false;
        return;
      }
      if (open) {
        playCue('ui_panel_open');
      }
    });
  });
  // A toast that warns of a true risk plays ui_warn when it shows (a held toast shows later, and plays then). The others are silent.
  let shown: string | undefined;
  stops.push(
    signals.effect(() => {
      const [toast] = visibleToasts();
      if (toast?.risk === true && toast.id !== shown) {
        playCue('ui_warn');
      }
      shown = toast?.id;
    }),
  );
  return () => {
    for (const stop of stops) {
      stop();
    }
  };
}
