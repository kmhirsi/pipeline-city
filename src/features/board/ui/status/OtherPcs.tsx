// The Status overlay's tags of the PCs that are not in focus. One in the picture has its tag over its case: with little space it has the name and the state alone, or one
// tag stands for a whole shelf. The rest is one count at the edge of the screen (docs/UI.md "Several machines"). A click shows the machine. A rack has a tag for all its
// servers, and the laptop one for the business (`thingTags.ts`).
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import type { MachineSummary } from '@/worker/protocol';
import { TagButton } from './TagButton';
import { TagFollower, keyOf } from './tagFollow';
import { goToThing, goToWorst, thingsNow } from './tagGo';
import type * as plans from './tagPlan';
import { nameAndState, nameOf, stateOf, worstOf } from './tagWords';

interface TagProps {
  tag: plans.Tag;
  machines: readonly MachineSummary[];
  follower: TagFollower;
}

function OtherTag({ tag, machines, follower }: TagProps): JSX.Element {
  const texts = machines.flatMap((m) => m.warnings.map((w) => w.text)),
    list = machines.map((m) => nameAndState(m)).join(', '),
    title = [`${list}. Click to go there (M: the next machine)`, ...texts].join('. ');
  return (
    <TagButton
      tag={tag}
      says={{ ...stateOf(machines), name: nameOf(machines), rate: null, texts, title }}
      label={`Show ${list}`}
      follower={follower}
      onClick={() => {
        goToWorst(machines);
      }}
    />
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
      onClick={() => {
        goToWorst(machines);
      }}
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

/** The tags of all but the machine in view. A server has none: its rack has one for all of them. `near`: the case view, or a rack. */
export function OtherPcs({ near }: { near: boolean }): JSX.Element {
  const { inView, machines } = machinesView.value,
    // (a PC in Parts is not in the room)
    others = machines.filter((m) => m.id !== inView && m.kind === 'pc' && m.place !== null),
    follower = useMemo(() => new TagFollower(), []),
    things = thingsNow(near),
    pick = (ids: readonly plans.TagId[]): MachineSummary[] => others.filter((m) => ids.includes(m.id)),
    { tags, away } = follower.plan.value,
    gone = pick(away);
  // (after the tag and the warnings, which are drawn before it, have their places)
  useEffect(() => {
    follower.show([
      ...others.map(({ id, place }) => ({ id, shelf: place?.split('-')[0] ?? '' })),
      ...things.map(({ id, machines: { length } }) => ({ id, shelf: id, small: length === 0 })),
    ]);
  });
  useEffect(() => follower.start(), [follower]);
  return (
    <>
      {tags
        .map((t) => ({ t, ms: pick(t.ids) }))
        .map(({ t, ms }) =>
          ms.length > 0 ? <OtherTag key={keyOf(t)} tag={t} machines={ms} follower={follower} /> : null,
        )}
      {tags.map((t) => {
        const thing = things.find(({ id }) => t.ids.includes(id));
        return thing ? (
          <TagButton
            key={thing.id}
            tag={t}
            says={thing}
            label={`${thing.name}: ${thing.word}`}
            follower={follower}
            onClick={() => {
              goToThing(thing);
            }}
          />
        ) : null;
      })}
      {gone.length > 0 && <Away machines={gone} />}
    </>
  );
}
