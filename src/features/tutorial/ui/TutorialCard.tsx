import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { playCue } from '@/app/audio/engine';
import { typeTickDue } from '@/app/audio/uiCues';
import { keepFocus } from '@/core/ui/kit/heldFocus';
import { CardActions, CardHead, Meter } from './cardParts';
import { CHAR_MS, pagesOf } from './dialogue';
import { reducedMotion } from './motion';
import type { StepView } from './tutorialView';

/** The page being read and how many of its characters are written. A new text starts at its first page. `whole`: the text is one page. */
function useTypedPages(text: string, whole: boolean) {
  const pages = whole ? [text] : pagesOf(text);
  const [page, setPage] = useState(0);
  const [n, setN] = useState(0);
  const cur = pages[Math.min(page, pages.length - 1)] ?? '';
  useEffect(() => {
    setPage(0);
    setN(0);
  }, [text]);
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | undefined;
    if (reducedMotion()) {
      setN(cur.length);
    } else {
      setN(0);
      id = setInterval(() => {
        setN((k) => {
          if (k >= cur.length) {
            clearInterval(id);
            return k;
          }
          return k + 1;
        });
      }, CHAR_MS);
    }
    return () => {
      clearInterval(id);
    };
  }, [cur]);
  return {
    cur,
    n,
    more: page < pages.length - 1,
    showAll: () => {
      setN(cur.length);
    },
    turn: () => {
      setPage(page + 1);
    },
  };
}

/** One tick per third character as the text types (a skip to the end plays none: only single steps count). */
function useTypeTick(n: number): void {
  const typedRef = useRef(0);
  useEffect(() => {
    const prev = typedRef.current;
    typedRef.current = n;
    if (n === prev + 1 && typeTickDue(n) && !reducedMotion()) {
      playCue('ui_type_tick');
    }
  }, [n]);
}

/**
 * JRPG-style dialogue: the text types out, a click (or Enter) completes the page, and the bobbing triangle shows a
 * finished page; on a page with more after it, the click turns the page. The unwritten rest stays in the layout, invisible,
 * so the box never jumps while it types. Reduced motion shows the whole page at once. `held`: the box of a message that holds the clock.
 * Its text is one page, so its button is the one thing to press, and the box leaves the focus on that button.
 */
export function Dialogue({ text, held = false }: { text: string; held?: boolean }): JSX.Element {
  const { cur, n, more, showAll, turn } = useTypedPages(text, held);
  useTypeTick(n);
  const done = n >= cur.length;
  const advance = () => {
    if (!done) {
      showAll();
    } else if (more) {
      turn();
    }
  };
  const finished = more ? 'more' : 'end';
  return (
    <button
      type="button"
      class="dlg"
      data-cue="ui_click"
      onClick={advance}
      tabIndex={held ? -1 : 0}
      onMouseDown={held ? keepFocus : undefined}
      aria-label={more || !done ? 'Next' : 'Dialogue'}
    >
      <span class="dlg-text" aria-live="polite">
        <span>{cur.slice(0, n)}</span>
        <span class="dlg-rest">{cur.slice(n)}</span>
      </span>
      {!held && (
        <span class={`dlg-next ${done && more ? 'on' : ''}`} aria-hidden="true">
          Click to continue
        </span>
      )}
      <span class={`dlg-arrow ${done ? finished : ''}`} aria-hidden="true" />
    </button>
  );
}

/** A line that is only "nothing yet, hold on" and not a mistake: shown calmly, without the warning colour. */
const isWaiting = (t: string) => /^(?:No key yet|Waiting for|Need \S+ more)|still starting/iu.test(t);

/** What the card says about its step: the text, the meter, the notes and the buttons. */
function StepText({ view }: { view: StepView }) {
  const { step, problem } = view;
  const meter = step.meter?.(view.snapshot);
  const goal = step.goal?.(view.snapshot) ?? step.todo;
  return (
    <>
      <div class="ptitle">{step.title}</div>
      <Dialogue text={step.text} />
      {goal !== undefined && <div class="pline goal">{goal}</div>}
      {meter && <Meter pct={meter.pct} label={meter.label} />}
      {problem !== '' && (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element is inline: the note keeps its box
        <div class={`pline ${isWaiting(problem) ? 'wait' : 'warn'}`} role="status">
          {problem}
        </div>
      )}
      <CardActions action={view.action} />
    </>
  );
}

/** The card at the side: the step waits for an action, the clock runs and the scene stays clear. */
export function StepCard({ view }: { view: StepView }): JSX.Element {
  const { step, label, problem, praise, offscreen, showMe } = view;
  return (
    <aside class="card tut" ref={view.cardRef} aria-label="Tutorial" data-step={step.id}>
      <i class="tut-new" key={`new-${step.id}`} aria-hidden="true" />
      {view.tip && problem === '' && (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the div and its styles stay
        <div class="tut-tip" role="note">
          Tip: press and hold the glowing part, move it to the glowing spot, then let go. On a touch screen, drag with
          your finger.
        </div>
      )}
      {praise !== null && (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element is inline: the note keeps its box
        <div class="tut-praise" role="status" key={praise}>
          ✓ {praise}: done
        </div>
      )}
      <div class="tut-in">
        <CardHead label={label} offscreen={offscreen} showMe={showMe} skip={view.skip} />
        <div class="tut-text" key={step.id}>
          <StepText view={view} />
        </div>
      </div>
    </aside>
  );
}
