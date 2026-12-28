// The row over a category of the shop: one button for each maker, "Works in my PC", and what the short list leaves out.
import type { ComponentChildren, JSX } from 'preact';
import * as brands from '@/core/render/brands';
import { Icon } from '@/core/ui/kit/Icons';
import type { IconName } from '../pickerTypes';
import type { ListView } from './listView';
import { machineWords } from './machineWords';
import { MakerMark } from './MakerMark';
import { hiddenWords } from './shortList';
import * as state from './state';

/** One switch of the list, on or off. */
interface SwitchProps {
  on: boolean;
  icon: IconName;
  flip: () => void;
  title?: string;
  children: ComponentChildren;
}
function Switch({ on, icon, flip, title, children }: SwitchProps): JSX.Element {
  return (
    <button type="button" class={`ch-switch ${on ? 'on' : ''}`} aria-pressed={on} title={title} onClick={flip}>
      <Icon name={icon} size={12} /> {children}
    </button>
  );
}

function MakerButtons({ makers }: { makers: ListView['makers'] }): JSX.Element {
  const on = state.makerFilter.value;
  return (
    <span class="k-seg ch-makers">
      <button
        type="button"
        class={on === null ? 'on' : ''}
        aria-pressed={on === null}
        onClick={() => {
          state.makerFilter.value = null;
        }}
      >
        All makers
      </button>
      {makers.map(({ id, n }) => (
        <button
          type="button"
          key={id}
          class={on === id ? 'on' : ''}
          aria-pressed={on === id}
          aria-label={brands.BRANDS[id].word}
          onClick={() => {
            state.makerFilter.value = on === id ? null : id;
          }}
        >
          <MakerMark id={id} h={15} word /> <em>{n}</em>
        </button>
      ))}
    </span>
  );
}

const putAway = (hidden: ListView['hidden'], count: number): string =>
  hidden.later === count
    ? `${count} more ${count === 1 ? 'part comes' : 'parts come'} at a later level.`
    : `${count} more ${count === 1 ? 'part is' : 'parts are'} not shown: ${hiddenWords(hidden)}.`;

/** Says that parts are put away, how many and why, with the switch that shows them. */
export function HiddenLine({ hidden, count }: Pick<ListView, 'hidden' | 'count'>): JSX.Element | null {
  if (count === 0) {
    return null;
  }
  const on = state.showAll.value;
  return (
    <p class="ch-hidden">
      <span>{on ? 'All parts are shown.' : putAway(hidden, count)}</span>
      <Switch on={on} icon={on ? 'up' : 'down'} flip={state.flipAll}>
        {on ? 'Short list' : `Show all`}
      </Switch>
    </p>
  );
}

export function ChoiceFilters({ view, here }: { view: ListView; here: boolean }): JSX.Element | null {
  const asks = here && (view.misfits > 0 || state.onlyFits.value);
  if (view.makers.length === 0 && !asks) {
    return null;
  }
  return (
    <div class="ch-filters">
      {view.makers.length > 0 && <MakerButtons makers={view.makers} />}
      {asks && (
        <Switch
          on={state.onlyFits.value}
          icon="check"
          flip={state.flipFits}
          title="Show only the parts that the board, the supply and the places of this machine can take"
        >
          Works in {machineWords()}
        </Switch>
      )}
    </div>
  );
}
