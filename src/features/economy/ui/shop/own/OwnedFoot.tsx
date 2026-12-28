// The parts of a shop tile's foot: the lock of a level, the price that is too dear, and for a part that the player has, how many, and the presses that fit it or buy another one.
import type { JSX } from 'preact';
import { purchase, snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { openMilestones } from '@/core/ui/state';
import * as levelUi from '../../progress/levelui';
import type { LadderStep } from '../pickerTypes';
import { FitButton } from './FitButton';
import { fitPlan, ownOf, ownWords } from './own';

/** The lock and "Level N" of an item the player level still gates. Pressing it opens the milestone screen at that level. */
export function LockBadge({ lock, reason }: { lock: levelUi.LevelLock; reason?: string | undefined }): JSX.Element {
  return (
    <button
      type="button"
      class="lockbadge"
      title={reason}
      aria-label={`Locked: unlocks at Level ${lock.level}, ${lock.name}. Show the levels`}
      onClick={(e) => {
        e.stopPropagation();
        openMilestones(lock.level);
      }}
    >
      <Icon name="lock" size={11} /> {levelUi.lockBadge(lock)}
    </button>
  );
}

/** The button on a fitted or spare tile (or board card) that buys another copy, which goes into the inventory. `extra`: the machine in view has no place for one. */
function MoreButton({
  specId,
  more,
  extra,
}: {
  specId: string;
  more: levelUi.MoreOffer | undefined;
  extra: boolean;
}): JSX.Element | null {
  if (!more || (more.state !== 'ready' && more.state !== 'poor')) {
    return null;
  }
  const free = more.free === true;
  const cost = free ? 'free' : fmtMoney(more.price);
  if (more.state === 'poor') {
    return <TooDear price={cost} reason={more.reason} />;
  }
  return (
    <button
      type="button"
      class={`primary buy more ${extra ? 'extra' : ''}`}
      aria-label={free ? 'Take another' : `Buy another for ${cost}`}
      title={free ? 'Take another. It goes into Parts.' : `Buy another for ${cost}. It goes into Parts.`}
      onClick={() => {
        purchase(specId);
      }}
    >
      {free ? 'Take' : `Buy ${cost}`}
    </button>
  );
}

/** The price of a part that the player has not the money for, and what he still needs. */
export function TooDear({ price, reason }: { price: string; reason: string | undefined }): JSX.Element {
  return (
    <span class="need dear" title={reason}>
      <b>{price}</b> {reason}
    </span>
  );
}

/** The foot of a part you own: how many are fitted and in Parts, the press that fits a spare, and the offer of another copy. */
export function OwnedFoot({ step }: { step: LadderStep }): JSX.Element {
  const { fitted = 0, spares = 0, state, reason } = step,
    s = snapshot.value,
    own = s === null ? null : ownOf(s, step.specId),
    plan = s === null || own === null || spares === 0 ? null : fitPlan(s, own.spare),
    // (a spare that the sim will not fit right now: the hover text says why)
    isShut = state === 'crate' && reason?.startsWith('In Parts') !== true;
  return (
    <>
      <span class={`need ${isShut ? 'warn' : 'ok'}`} title={isShut ? reason : undefined}>
        <Icon name={isShut ? 'lock' : 'check'} size={11} />
        {step.goesTo === 'wall' ? 'In place' : ownWords(fitted, spares)}
      </span>
      {plan !== null && !plan.isDown && <FitButton plan={plan} kind="buy" />}
      <MoreButton specId={step.specId} more={step.more} extra={fitted > 0 && own?.open === 0} />
    </>
  );
}
