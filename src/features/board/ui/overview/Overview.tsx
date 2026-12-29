// The Overview tab of the Machine window (docs/UI.md "The Machine window"): what matters now with its button, where the processor's time goes, the parts, and the raw numbers folded.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { SayAdvice } from '@/features/economy/ui/progress/next/SayAdvice';
import { Say } from '@/core/ui/kit/say/Say';
import { Numbers } from '@/core/ui/panels/Stats';
import { feedInView } from '../perf/gameFeed';
import { act } from './leadAct';
import { overviewNow } from './overviewNow';
import { Parts, TimeBar, Warnings } from './parts';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the tab
import './overview.css';

export function Overview(): JSX.Element | null {
  const s = snapshot.value;
  if (!s) {
    return null;
  }
  const { lead, others, busy, time, rows } = overviewNow(s, feedInView.value?.read() ?? null);
  return (
    <div class="stats ov">
      <SayAdvice>
        <Say
          tone={lead.tone}
          head={lead.head}
          text={lead.text}
          label={lead.act?.label ?? null}
          go={() => {
            if (lead.act) {
              act(lead.act);
            }
          }}
        />
      </SayAdvice>
      <Warnings alerts={others} />
      {s.powered && <TimeBar time={time} idle={!busy} />}
      {rows.length > 0 && <Parts rows={rows} />}
      <Numbers s={s} />
    </div>
  );
}
