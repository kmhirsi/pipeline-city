// The Status overlay's tags of the PCs that are not in focus. One in the picture has its tag over its case: with little space it has the name and the state alone, or one
// tag stands for a whole shelf. The rest is one count at the edge of the screen (docs/UI.md "Several machines"). A click shows the machine.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { focusMachine, machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import type { MachineSummary } from '@/worker/protocol';
import { TagFollower, keyOf } from './tagFollow';
import type * as plans from './tagPlan';
import { nameAndState, nameOf, stateOf, worstOf } from './tagWords';

const go = (ms: readonly MachineSummary[]) => (): void => {
  const to = worstOf(ms);
  if (to) {
    focusMachine(to.id);
  }
};

interface TagProps {
  tag: plans.Tag;
  machines: readonly MachineSummary[];
  follower: TagFollower;
}

function OtherTag({ tag, machines, follower }: TagProps): JSX.Element {
  const box = useRef<HTMLButtonElement>(null),
    key = keyOf(tag),
    { word, tone } = stateOf(machines),
    texts = machines.flatMap((m) => m.warnings.map((w) => w.text)),
    list = machines.map((m) => nameAndState(m)).join(', ');
  useLayoutEffect(() => (box.current ? follower.hold(key, box.current) : undefined), [follower, key]);
  return (
    <button
      ref={box}
      type="button"
      class={`st-at st-other ${tag.form} k-plate`}
      data-tone={tone}
      data-cue="ui_click"
      title={[`${list}. Click to go there (M: the next machine)`, ...texts].join('. ')}
      aria-label={`Show ${list}`}
      onClick={go(machines)}
    >
      <span class="st-state">
        <span class="st-lab">{nameOf(machines)}</span>
        <span class="st-word">{word}</span>
      </span>
      {texts.length > 0 && tag.form !== 'short' && (
        <span class="st-warned">
          <Icon name="warn" size={18} />
          {texts.length}
        </span>
      )}
      {tag.form === 'full' && <Icon name="next" size={18} class="st-go" />}
    </button>
  );
}

/** The machines that no tag shows: how many, and the worst that is wrong there. */
function Away({ machines }: { machines: readonly MachineSummary[] }): JSX.Element {
  const why = worstOf(machines)?.why ?? null,
    [only] = machines,
    label = machines.length === 1 && only ? nameAndState(only) : `${machines.length} more PCs`;
  return (
    <button
      type="button"
      class="st-away k-plate"
      data-cue="ui_click"
      title={[...machines.map((m) => nameAndState(m)), 'Click to go there'].join('. ')}
      onClick={go(machines)}
    >
      {label}
      {why !== null && (
        <span class="st-warned">
          <Icon name="warn" size={16} />
          <i>{why}</i>
        </span>
      )}
    </button>
  );
}

/** Nothing with one machine. A server has no tag: it is seen, and clicked, in its rack. */
export function OtherPcs(): JSX.Element {
  const { inView, machines } = machinesView.value,
    // (a PC in Parts is not in the room)
    others = machines.filter((m) => m.id !== inView && m.kind === 'pc' && m.place !== null),
    follower = useMemo(() => new TagFollower(), []),
    pick = (ids: readonly number[]): MachineSummary[] => others.filter((m) => ids.includes(m.id)),
    { tags, away } = follower.plan.value,
    gone = pick(away);
  // (after the tag and the warnings, which are drawn before it, have their places)
  useEffect(() => {
    follower.show(others.map(({ id, place }) => ({ id, shelf: place?.split('-')[0] ?? '' })));
  });
  useEffect(() => follower.start(), [follower]);
  return (
    <>
      {tags
        .map((t) => ({ t, ms: pick(t.ids) }))
        .map(({ t, ms }) =>
          ms.length > 0 ? <OtherTag key={keyOf(t)} tag={t} machines={ms} follower={follower} /> : null,
        )}
      {gone.length > 0 && <Away machines={gone} />}
    </>
  );
}
