// The View ladder (the bottom left tab): Room, Case, Board, Chip. Each step flies the camera there, and the step the camera is at is lit.
import type { JSX } from 'preact';
import { computed } from '@preact/signals';
import { viewInset } from '@/app/hover';
import { cameraRev } from '@/app/interaction';
import { Icon } from '@/core/ui/kit/Icons';
import { anchorOf, atRoom, flyTo } from '../render/board';
import { stepAt } from './viewStep';

type Step = ReturnType<typeof stepAt>;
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

/** The step the camera is at now: the world's room flag, then how large the board is on screen (`viewStep.ts`). Null before the 3D world answers. */
function stepNow(): Step | null {
  const b = anchorOf('board');
  const inset = viewInset.value;
  const w = globalThis.innerWidth - inset.left - inset.right;
  const h = globalThis.innerHeight - inset.top - inset.bottom;
  if (!b || !(w > 0) || !(h > 0)) {
    return null;
  }
  return stepAt(Math.max(b.w / w, b.h / h), atRoom());
}

/** (a computed: the camera moves every frame of a flight, and the ladder draws again only when the step changes) */
const viewStep = computed<Step | null>(() => {
  // oxlint-disable-next-line typescript/no-unused-expressions -- read to subscribe: the step is measured again when the camera moves
  cameraRev.value;
  return stepNow();
});

export function ViewLadder(): JSX.Element {
  const cur = viewStep.value;
  return (
    <nav class="hud-view k-plate" aria-label="View">
      <span class="hs-lab hud-foot-lab" aria-hidden="true">
        View
      </span>
      <div class="view-steps">
        {STEPS.map((st) => (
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
