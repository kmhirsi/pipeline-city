/* oxlint-disable import/max-dependencies -- the comparison joins the pictures, the numbers, the fit and the buy buttons */
// Two parts side by side: what each costs and the button that buys it, their numbers back to back, what the machine in view says to each, and which one is quicker at the
// player's jobs.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { JOB_CLASS_LABEL } from '../../progress/leveluiIcons';
import { PartArt } from '../PartArt';
import { RungFoot } from '../PickerRung';
import type { LadderStep } from '../pickerTypes';
import { splitName } from '../shopdata';
import { CompareNumbers } from './CompareNumbers';
import { jobShares, speedOn, workOf } from './facts';
import { fitLines } from './fit';
import { machineWords } from './machineWords';
import { MakerMark } from './MakerMark';
import { makerOf, takeLine } from './makers';
import * as state from './state';

interface CompareProps {
  s: Snapshot;
  /** Every part of the category. */
  items: readonly LadderStep[];
  /** Are these parts for the kind of machine in view? */
  here: boolean;
}

interface Side {
  step: LadderStep;
  title: string;
  detail: string;
  maker: ReturnType<typeof makerOf>;
}

function sideFor(items: readonly LadderStep[], id: string | undefined): Side | null {
  const step = items.find((x) => x.specId === id);
  return step === undefined ? null : { step, ...splitName(step.name), maker: makerOf(step.specId) };
}

/** Why the part cannot be bought now, in words: the button's place has only the price or a lock. */
const whyNot = ({ state: now, reason }: LadderStep): string =>
  ['poor', 'blocked', 'level', 'locked'].includes(now) ? (reason ?? '') : '';

/** A part's head: its picture, its maker, its name, and the button that buys it. */
function Head({ side }: { side: Side }): JSX.Element {
  const { step, title, detail, maker } = side;
  return (
    <header class="ch-head">
      <PartArt id={step.specId} size={190} />
      <div>
        {maker !== null && <MakerMark id={maker} h={26} word />}
        <h3>{title}</h3>
        <p>{detail}</p>
        <span class="ch-buy" data-buy={step.specId}>
          <RungFoot step={step} />
        </span>
        {whyNot(step) !== '' && <small>{whyNot(step)}</small>}
      </div>
    </header>
  );
}

/** What the player's machine says to a part, and when to take it. */
function Verdict({ s, side, here, rival }: { s: Snapshot; side: Side; here: boolean; rival: boolean }): JSX.Element {
  const lines = here ? fitLines(s, side.step.specId) : [],
    take = rival && side.maker !== null ? takeLine(side.maker) : '';
  return (
    <section class="ch-verdict">
      {lines.length > 0 && <h4>In {machineWords()}</h4>}
      {lines.map((x) => (
        <p key={x.label} class={x.ok ? 'ok' : 'bad'}>
          <Icon name={x.ok ? 'check' : 'warn'} size={12} /> <span>{x.label}</span> <b>{x.text}</b>
        </p>
      ))}
      {take !== '' && (
        <>
          <h4>Take it when</h4>
          <p class="take">{take}</p>
        </>
      )}
    </section>
  );
}

/** The player's jobs by their share, and which of the two processors is quicker at each. */
function Jobs({ s, a, b }: { s: Snapshot; a: Side; b: Side }): JSX.Element | null {
  const shares = jobShares(s.level.level).map(({ id, pct }) => {
    const va = speedOn(a.step.specId, id),
      vb = speedOn(b.step.specId, id);
    return { id, pct, name: (va > vb ? a : b).title, times: Math.max(va, vb) / Math.min(va, vb), same: va === vb };
  });
  if (shares.some((x) => !Number.isFinite(x.times))) {
    return null; // (no processors)
  }
  return (
    <footer class="ch-jobs">
      <span>Your clients now</span>
      {shares.map((x) => (
        <div key={x.id} style={{ flexGrow: x.pct }} title={JOB_CLASS_LABEL[x.id]?.hint}>
          <b>{JOB_CLASS_LABEL[x.id]?.label ?? x.id}</b>
          <em>{x.pct}%</em>
          <small>{x.same ? 'the same' : `${x.name} ${x.times.toFixed(1)}x`}</small>
        </div>
      ))}
    </footer>
  );
}

export function SideBySide({ s, items, here }: CompareProps): JSX.Element | null {
  const a = sideFor(items, state.marked.value[0]),
    b = sideFor(items, state.marked.value[1]);
  if (a === null || b === null) {
    return null;
  }
  const rival = a.maker !== b.maker;
  return (
    <div class="ch-compare">
      <button
        type="button"
        class="ch-switch ch-back"
        onClick={() => {
          state.comparing.value = false;
        }}
      >
        Back to the list
      </button>
      <div class="ch-heads">
        <Head side={a} />
        <Head side={b} />
      </div>
      <Verdict s={s} side={a} here={here} rival={rival} />
      <CompareNumbers work={workOf(s, here)} a={a.step.specId} b={b.step.specId} />
      <Verdict s={s} side={b} here={here} rival={rival} />
      <Jobs s={s} a={a} b={b} />
    </div>
  );
}
