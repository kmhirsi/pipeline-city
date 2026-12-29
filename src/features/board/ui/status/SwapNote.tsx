// The line in the lane under the level while a part waits for a job, with the presses that end the wait, and while the machine is off for the change.
import type { JSX } from 'preact';
import { nameInView } from '@/app/machinesView';
import { cancelSwap, hurrySwap, snapshot, speed } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { waitingThing } from '@/features/os/ui/setup/setupModel';
import { openSetup } from '@/features/os/ui/setup/setupOpen';
import type { SetupThing } from '@/features/os/ui/setup/setupTypes';
import { swapWords } from './swapWords';

const ChangeLink = ({ thing }: { thing: SetupThing }): JSX.Element => (
  <button
    type="button"
    class="k-link"
    data-cue="ui_click"
    title="Choose again how it is set up"
    onClick={() => {
      openSetup(thing);
    }}
  >
    Change
  </button>
);

export function SwapNote(): JSX.Element | null {
  const s = snapshot.value,
    said = s && swapWords(s, speed.value === 0);
  if (!said) {
    return null;
  }
  const { head, text, now } = said,
    thing = waitingThing(s);
  return (
    <div
      class="swap-note k-toast k-plate"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the element stays
      role="status"
    >
      <Icon name="clock" size={15} />
      <b>{head}</b>
      <span>{text}</span>
      {now !== null && (
        <>
          <button
            type="button"
            class="k-link"
            data-cue="ui_confirm"
            title={`${nameInView.value} goes off now: ${now}`}
            onClick={() => {
              hurrySwap();
            }}
          >
            {thing === null ? 'Swap now' : 'Restart now'}
          </button>
          <span class="sn-cost">({now})</span>
          {thing !== null && <ChangeLink thing={thing} />}
          <button
            type="button"
            class="k-link"
            data-cue="ui_back"
            title="Nothing is changed: the parts stay in Parts"
            onClick={() => {
              cancelSwap();
            }}
          >
            Cancel
          </button>
        </>
      )}
    </div>
  );
}
