import type { JSX } from 'preact';
import { highlight } from '@/app/interaction';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import { SECOND_PC } from '../../sim/machineOffers';
import type * as picker from './picker';
import { buyStep } from './own/comesIn';
import { LockBadge, OwnedFoot, TooDear } from './own/OwnedFoot';
import { PartArt } from './PartArt';
import { shortName } from './pickerText';

/** Where a thing that has a place of its own goes when it is bought, and the tag that it has in place of a tier. */
const PLACES = {
  room: { goes: 'into Parts, then you choose its place in the room', tag: 'The room' },
  rack: { goes: 'into a rack, and its parts into Parts', tag: 'Server' },
  wall: { goes: 'on your wall', tag: 'The room' },
  shelf: { goes: 'on the shelf of your PCs', tag: 'The room' },
} as const;

function BuyButton({ step }: { step: picker.LadderStep }): JSX.Element {
  const free = step.free === true;
  const cost = free ? 'free' : fmtMoney(step.price ?? 0);
  const where = step.goesTo === undefined ? 'into Parts' : PLACES[step.goesTo].goes;
  return (
    <button
      type="button"
      class="primary buy"
      onClick={() => {
        // (the click goes on to the tile: what the player buys is the part in view)
        buyStep(step);
      }}
      title={free ? `Take one. It goes ${where}.` : `Buy for ${cost}. It goes ${where}.`}
    >
      {free ? 'Take' : `Buy ${cost}`}
    </button>
  );
}

/** A new PC: the player chooses its parts first, and what lies in Parts makes it cheaper than its price here. */
const ChooseButton = ({ step }: { step: picker.LadderStep }): JSX.Element => (
  <button
    type="button"
    class="primary buy"
    title="Choose its parts, then its place in the room"
    onClick={() => {
      buyStep(step);
    }}
  >
    {step.free === true ? 'Choose' : `From ${fmtMoney(step.price ?? 0)}`}
  </button>
);

/** What the rung offers: what you own, the buy button, or why there is none. */
export function RungFoot({ step }: { step: picker.LadderStep }): JSX.Element | null {
  const { state, reason } = step;
  if (step.specId === SECOND_PC.id && (state === 'ready' || state === 'poor')) {
    return <ChooseButton step={step} />;
  }
  if (state === 'installed' || state === 'crate') {
    return <OwnedFoot step={step} />;
  }
  if (state === 'ready') {
    return <BuyButton step={step} />;
  }
  if (state === 'poor') {
    return <TooDear price={step.free === true ? 'free' : fmtMoney(step.price ?? 0)} reason={reason} />;
  }
  if (state === 'level') {
    return step.lock ? <LockBadge lock={step.lock} reason={reason} /> : null;
  }
  return (
    <span class={`need ${state === 'blocked' ? 'bad' : 'mute'}`} title={reason}>
      <Icon name="lock" size={11} /> {state === 'blocked' ? 'Blocked' : 'Later'}
    </span>
  );
}

/** The rung's tooltip: the reason when there is one, and the warning after it. */
function rungTitle(step: picker.LadderStep): string | undefined {
  let title = step.reason;
  if (title === undefined && step.state !== 'crate') {
    title = step.state === 'installed' && step.goesTo === undefined ? 'Fitted in the machine' : step.name;
  }
  return step.warn !== undefined && step.warn !== '' ? `${String(title)}. Warning: ${step.warn}` : title;
}

function rungClass(step: picker.LadderStep, picked: boolean): string {
  const pulse = highlight.value.includes(`buy:${step.specId}`) ? 'pulse' : '';
  return `rung ${step.state} ${step.soon === true ? 'soon' : ''} ${picked ? 'picked' : ''} ${pulse}`;
}

/** One upgrade rung: owned, next (buy), blocked or later. Pressing the card compares it with the current part. */
export function Rung({
  step,
  picked,
  onPick,
  head,
}: {
  step: picker.LadderStep;
  picked: boolean;
  onPick: (id: string) => void;
  /** The words over the picture, in place of the tier. */
  head?: string | undefined;
}): JSX.Element {
  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the card holds its own buttons, and a button cannot hold a button
      role="button"
      tabIndex={0}
      data-buy={step.specId}
      class={rungClass(step, picked)}
      title={rungTitle(step)}
      aria-pressed={picked}
      onClick={() => {
        onPick(step.specId);
      }}
      onKeyDown={(e) => {
        // (a key on a button of the foot is for that button)
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onPick(step.specId);
        }
      }}
    >
      {step.warn !== undefined && step.warn !== '' && (
        <span class="rwarn" aria-label={`Warning: ${step.warn}`}>
          <Icon name="warn" size={11} />
        </span>
      )}
      <span class="rtier">{head ?? (step.goesTo === undefined ? `Tier ${step.tier}` : PLACES[step.goesTo].tag)}</span>
      <PartArt id={step.specId} size={76} />
      <span class="rname">{shortName(step.name)}</span>
      <span class="rfoot">
        <RungFoot step={step} />
      </span>
    </div>
  );
}
