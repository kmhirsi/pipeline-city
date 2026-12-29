// The "Set up" sheet on the right edge: one question about a new drive or OS with a good answer filled in, and one restart that does all of it (../../OS.md "The Set up
// sheet"). The model is `setupModel.ts`; `setupOpen.ts` opens it.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { nameInView } from '@/app/machinesView';
import { PanelHead } from '@/core/ui/kit/Panel';
import type { Snapshot } from '@/worker/protocol';
import { SetupFoot } from './SetupFoot';
import { closeSetup, setupShown } from './setupOpen';
import type { Setup } from './setupTypes';
import { Bar, Check, Option } from './setupRows';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the sheet
import './setup.css';

function useEscape(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        closeSetup();
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, []);
}

function Sheet({ s, x }: { s: Snapshot; x: Setup }): JSX.Element {
  // (what the player has asked for already is filled in when he comes back to change it)
  const asked = x.choices.find((c) => s.setUp !== undefined && JSON.stringify(c.order) === JSON.stringify(s.setUp)),
    [picked, setPicked] = useState<string | null>(asked?.id ?? null),
    now = x.choices.find((c) => c.id === (picked ?? x.suggested)) ?? x.choices[0];
  useEscape();
  if (!now) {
    return <p class="su-text">There is no drive for it.</p>;
  }
  return (
    <>
      <div class="k-drawer-body su-body">
        {x.gain !== null && <p class="su-text">{x.gain}</p>}
        {x.needs.length > 0 && <h3>What it needs</h3>}
        {x.needs.map((n) => (
          <Check key={n.name} ok={n.ok} name={n.name} text={n.text} />
        ))}
        <h3 id="su-q">{x.question}</h3>
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles */}
        <div class="su-opts" role="radiogroup" aria-labelledby="su-q">
          {x.choices.map((c) => (
            <Option
              key={c.id}
              c={c}
              on={c === now && c.why === null}
              tag={c.id === x.suggested && x.choices.length > 1}
              pick={() => {
                setPicked(c.id);
              }}
            />
          ))}
        </div>
        {now.keeps.length > 0 && <h3>What happens to my things</h3>}
        {now.keeps.map((text) => (
          <Check key={text} ok name="" text={text} />
        ))}
        {now.after.length > 0 && <h3>After it</h3>}
        {now.after.map((a) => (
          <Bar key={a.name} x={a} />
        ))}
      </div>
      <SetupFoot s={s} x={x} c={now} />
    </>
  );
}

/** Shows itself while there is something to set up; mounted once, with the windows of the machine. */
export function SetupSheet(): JSX.Element | null {
  const shown = setupShown.value;
  if (shown === null) {
    return null;
  }
  const { s, thing, setup } = shown;
  return (
    <aside tabIndex={-1} class="k-drawer k-plate lit setup" data-cue="ui_panel_open" aria-label="Set up">
      <PanelHead
        icon="disk"
        title={setup.title}
        sub={`Set up on ${nameInView.value}`}
        closeLabel="Close the set-up"
        onClose={closeSetup}
      />
      <Sheet key={JSON.stringify(thing)} s={s} x={setup} />
    </aside>
  );
}
