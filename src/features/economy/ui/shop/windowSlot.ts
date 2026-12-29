// The centre window slot (docs/pipeline-city-nav-ui, "Panels: three slots"): the Shop, the Jobs, the Almanac, the OS window, the laptop, the port table, the room's power and the levels share it,
// so one is open at a time. A window that opens shuts the one that was open. The dock loads this module (`DockButtons.tsx`).
import { batch, effect } from '@preact/signals';
import { almanacOpen } from '@/features/jobs/ui/almanacState';
import { logOpen } from '@/core/ui/panels/logState';
import {
  copyOpen,
  laptopOpen,
  milestones,
  newPcOpen,
  osOpen,
  portsOpen,
  roomPowerOpen,
  sellOpen,
  shopOpen,
} from '@/core/ui/state';

interface Win {
  open: () => boolean;
  shut: () => void;
}

const FLAGS = [
  shopOpen,
  logOpen,
  almanacOpen,
  osOpen,
  laptopOpen,
  portsOpen,
  copyOpen,
  newPcOpen,
  sellOpen,
  roomPowerOpen,
];

const WINDOWS: readonly Win[] = FLAGS.map((flag) => ({
  open: () => flag.value,
  shut: () => {
    flag.value = false;
  },
}));

const ALL: readonly Win[] = [
  ...WINDOWS,
  {
    open: () => milestones.value !== null,
    shut: () => {
      milestones.value = null;
    },
  },
];

/** True while a centre window is open (it covers the shelf). */
export const windowOpen = (): boolean => ALL.some((w) => w.open());

/** Shuts the open centre window. */
export function shutWindows(): void {
  batch(() => {
    for (const w of ALL) {
      if (w.open()) {
        w.shut();
      }
    }
  });
}

/** The windows that were open after the last pass. */
let before: readonly Win[] = [];

effect(() => {
  const now = ALL.filter((w) => w.open());
  const fresh = now.filter((w) => !before.includes(w));
  const keep = fresh.at(-1);
  if (now.length > 1 && keep !== undefined) {
    before = [keep];
    batch(() => {
      for (const w of now) {
        if (w !== keep) {
          w.shut();
        }
      }
    });
    return;
  }
  before = now;
});
