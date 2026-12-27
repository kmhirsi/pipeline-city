// The View ladder (the bottom left tab): Room, Case, Board, Chip, and Rack once a server rack stands. Each step flies the camera there, and the step the camera is at is lit.
import type { JSX } from 'preact';
import { serverSight } from '@/app/interaction';
import { Icon } from '@/core/ui/kit/Icons';
import { flyTo } from '../render/board';
import { rackStep, viewStep } from './viewStepNow';

type Step = NonNullable<typeof viewStep.value> | 'rack';
type IconId = Parameters<typeof Icon>[0]['name'];

/** The same move as the world's key (`render/three/world/keys.ts` listens on the window): the ladder and the keys cannot differ. */
const press = (key: string) => (): void => {
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { key }));
};

interface StepInfo {
  id: Step;
  label: string;
  icon: IconId;
  /** The key that does the same; none for the case. */
  cap?: string;
  title: string;
  go: () => void;
}

const STEPS: readonly StepInfo[] = [
  { id: 'room', label: 'Room', icon: 'home', cap: 'R', title: 'The whole room (R)', go: press('r') },
  {
    id: 'case',
    label: 'Case',
    icon: 'case',
    title: 'The computer case',
    go: () => {
      flyTo('case');
    },
  },
  { id: 'board', label: 'Board', icon: 'board', cap: 'B', title: 'The motherboard (B)', go: press('b') },
  { id: 'chip', label: 'Chip', icon: 'cpu', cap: 'F', title: 'Inside the processor (F)', go: press('f') },
];
/** The step to the server racks: it comes with the first rack. */
const RACK: StepInfo = {
  id: 'rack',
  label: 'Rack',
  icon: 'rack',
  cap: 'K',
  title: 'The server rack, then its rear (K)',
  go: press('k'),
};

/** The same steps at the server in view: its front, its inside, its processors; its rear is the rack's. */
const AT_SERVER = { front: 'case', open: 'board', cards: 'board', cpu: 'chip', rear: 'rack' } as const;

export function ViewLadder(): JSX.Element {
  const rack = rackStep.value,
    sight = serverSight.value,
    room = rack === 'here' ? 'rack' : viewStep.value,
    cur = sight === null ? room : AT_SERVER[sight];
  return (
    <nav class="hud-view k-plate" aria-label="View">
      <span class="hs-lab hud-foot-lab" aria-hidden="true">
        View
      </span>
      <div class={`view-steps ${rack === null ? '' : 'five'}`}>
        {(rack === null ? STEPS : [...STEPS, RACK]).map((st) => (
          <button
            type="button"
            key={st.id}
            class={`view-step ${cur === st.id ? 'on' : ''}`}
            data-cue="ui_click"
            data-view={st.id}
            aria-current={cur === st.id ? 'step' : undefined}
            aria-keyshortcuts={st.cap}
            title={st.title}
            onClick={st.go}
          >
            <Icon name={st.icon} size={15} />
            <span class="view-lab">{st.label}</span>
            {st.cap !== undefined && (
              <kbd class="k-kbd s" aria-hidden="true">
                {st.cap}
              </kbd>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
