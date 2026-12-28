// The button of the laptop's line of fact: it opens the place where the player can change it.
import type { JSX } from 'preact';
import { logOpen, logTab } from '@/core/ui/panels/logState';
import { openMachine } from '@/core/ui/state';
import type { Fact } from './facts';
import { closeLaptop, showApp } from './laptopState';

type Place = NonNullable<Fact['go']>;

const LABEL: Readonly<Record<Place, string>> = {
  jobs: 'See the jobs',
  machine: 'See the machine',
  marketing: 'See the campaigns',
};

function open(to: Place): void {
  if (to === 'marketing') {
    showApp('marketing');
    return;
  }
  closeLaptop();
  if (to === 'jobs') {
    logTab.value = 'now';
    logOpen.value = true;
  } else {
    openMachine('overview');
  }
}

export function FactButton({ to }: { to: Place }): JSX.Element {
  return (
    <button
      type="button"
      class="k-btn sm primary"
      data-cue="ui_click"
      onClick={() => {
        open(to);
      }}
    >
      {LABEL[to]}
    </button>
  );
}
