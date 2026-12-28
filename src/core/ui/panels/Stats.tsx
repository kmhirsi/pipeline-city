import type { VNode } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { cacheHitRate, cpiIpc, fmtNum, powerLevel, reputationChip, stallsByCause, totalStalls } from '../logic';
import { postBreakdown } from '@/features/economy/ui/progress/levelui';
import { history } from '../state';
import { Meter } from '../kit/Meter';
import { Icon } from '../kit/Icons';
import { Fold } from './StatsFold';

function Sparkline() {
  const h = history.value;
  if (h.length < 2) {
    return <div class="mute sub">collecting...</div>;
  }
  const w = 220;
  const ht = 36;
  const max = Math.max(1, ...h.map((x) => Math.max(x.retired, x.stalls)));
  const pts = (key: 'retired' | 'stalls') =>
    h
      .map((x, i) => `${((i / (h.length - 1)) * w).toFixed(1)},${(ht - 2 - (x[key] / max) * (ht - 4)).toFixed(1)}`)
      .join(' ');
  return (
    <svg
      class="spark"
      viewBox={`0 0 ${w} ${ht}`}
      role="img"
      aria-label="Instructions retired and stall cycles per tick, last minute"
    >
      <polyline class="s-ok" points={pts('retired')} fill="none" />
      <polyline class="s-warn" points={pts('stalls')} fill="none" stroke-dasharray="3 2" />
    </svg>
  );
}

function Speed({ c }: { c: Snapshot['counters'] }) {
  const perf = cpiIpc(c);
  return (
    <section>
      <h3>Speed of the processor</h3>
      <div class="kv" title="CPI. Lower is better: 1 is the ideal for a simple processor.">
        <span>cycles for one instruction (CPI)</span>
        <b>{perf ? fmtNum(perf.cpi, 2) : '-'}</b>
      </div>
      <div class="kv" title="IPC. Higher is better.">
        <span>instructions in one cycle (IPC)</span>
        <b>{perf ? fmtNum(perf.ipc, 2) : '-'}</b>
      </div>
      <div class="kv">
        <span>instructions done</span>
        <b>{c['retired'] ?? 0}</b>
      </div>
      <div class="kv">
        <span>cycles used</span>
        <b>{c['cycles'] ?? 0}</b>
      </div>
      <div class="kv" title="The processor guessed the next step wrong and threw the work away (a flush).">
        <span>wrong guesses</span>
        <b>{c['flushes'] ?? 0}</b>
      </div>
    </section>
  );
}

function Stalls({ c }: { c: Snapshot['counters'] }) {
  const stalls = stallsByCause(c);
  const stallMax = Math.max(1, ...stalls.map((x) => x.value));
  return (
    <section>
      <h3>
        Cycles spent waiting <span class="mute">({totalStalls(c)})</span>
      </h3>
      {stalls.map((x) => (
        <div class="bar-row" key={x.key} title={x.hint}>
          <span>{x.label}</span>
          <Meter value={x.value} max={stallMax} level="warn" label={x.label} text={String(x.value)} />
          <b>{x.value}</b>
        </div>
      ))}
    </section>
  );
}

function Cache({ c }: { c: Snapshot['counters'] }) {
  const hit = cacheHitRate(c);
  return (
    <Fold
      title="Cache"
      hint="The small memory next to the processor. A hit saves the trip to the RAM."
      note={hit === null ? undefined : `${(hit * 100).toFixed(0)}% found here`}
    >
      <div class="kv">
        <span>found in the cache</span>
        <b>{c['cacheHits'] ?? 0}</b>
      </div>
      <div class="kv">
        <span>not there: a trip to the RAM</span>
        <b>{c['cacheMisses'] ?? 0}</b>
      </div>
    </Fold>
  );
}

/** The power load against what the supply can deliver (the Machine drawer shows it on its Overview and its Power tabs). */
export function PowerLoad({ power }: { power: Snapshot['power'] }): VNode {
  return (
    <section>
      <h3>Power supply</h3>
      <div class="bar-row" title="Total draw against what the power supply can deliver.">
        <span>load</span>
        <Meter
          value={power.totalW}
          max={Math.max(power.budgetW, power.totalW, 1)}
          mark={power.budgetW}
          level={powerLevel(power.totalW, power.budgetW)}
          label="Power load against budget"
          text={`${power.totalW.toFixed(0)} of ${power.budgetW} watts`}
        />
        <b>
          {power.totalW.toFixed(0)}/{power.budgetW} W
        </b>
      </div>
    </section>
  );
}

function Boot({ s }: { s: Snapshot }) {
  const post = postBreakdown(s);
  return (
    <Fold
      title="Time to start"
      hint="What the machine tests at every start (POST) before it looks for a program. A machine with no OS does it for every job."
      note={`${post.total} s`}
    >
      {post.parts.map((p) => (
        <div class="kv" key={p.label} title={p.hint}>
          <span>{p.label}</span>
          <b>{p.ticks} s</b>
        </div>
      ))}
    </Fold>
  );
}

function Clients({ s }: { s: Snapshot }) {
  const rep = reputationChip(s);
  return (
    <Fold title="Clients" note={`${s.completed} served`} open={s.expired > 0 || rep.level !== ''}>
      <div class="kv" title={rep.title}>
        <span>reputation</span>
        <b class={rep.level}>{rep.why === '' ? rep.value : `${rep.value}, ${rep.why}`}</b>
      </div>
      <div class="kv" title="Jobs finished and paid">
        <span>served</span>
        <b>{s.completed}</b>
      </div>
      <div
        class="kv"
        title="Jobs the machine could not run, taken back by the client at their deadline. Each one costs reputation."
      >
        <span>expired</span>
        <b class={s.expired > 0 ? 'warn' : ''}>{s.expired}</b>
      </div>
      <div class="kv" title="Jobs you sent away yourself. Each costs a little reputation (free in the sandbox).">
        <span>declined</span>
        <b>{s.declined}</b>
      </div>
    </Fold>
  );
}

/** Every number of the machine, folded: the Overview above it says what they mean. */
export function Numbers({ s }: { s: Snapshot }): VNode {
  return (
    <details class="ov-more">
      <summary>
        <Icon name="next" size={14} />
        All the numbers
      </summary>
      <Speed c={s.counters} />
      <Stalls c={s.counters} />
      <Cache c={s.counters} />
      <Boot s={s} />
      <Clients s={s} />
      <section>
        <h3>Last minute</h3>
        <Sparkline />
        <div class="legend">
          <span class="key ok" /> instructions done <span class="key warn" /> cycles spent waiting
        </div>
      </section>
    </details>
  );
}
