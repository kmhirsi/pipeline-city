import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { Icon } from '@/core/ui/kit/Icons';
import { PanelHead } from '@/core/ui/kit/Panel';
import * as levelUi from './levelui';
import { fmtNum } from '@/core/ui/logic';
import { useModalFocus } from './milestoneFocus';
import { UnlockChip } from './UnlockChip';
import { closeMilestones, milestones, openMilestones } from '@/core/ui/state';

/** The sandbox's chip: "rules level N", with no progress. */
function SandboxChip({ m }: { m: ReturnType<typeof levelUi.levelBar> }): JSX.Element {
  return (
    <button
      type="button"
      class="lvl-chip"
      data-cue="ui_click"
      data-cue-next="ui_transition_in"
      title={m.tooltip}
      aria-label={`Rules level ${m.level}, ${m.name}. Open the levels`}
      onClick={() => {
        openMilestones();
      }}
    >
      {m.label}
    </button>
  );
}

/**
 * The HUD level bar: level number and name, the next goal in one line, a thin progress bar to it and the client base as a fraction.
 * Hover explains "client base" in plain words; a click opens the milestone screen. In the sandbox it is a chip
 * ("rules level N") because the sandbox pins the rules level and has no progress.
 */
export function LevelBar({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  const m = levelUi.levelBar(s, machines);
  if (m.sandbox) {
    return <SandboxChip m={m} />;
  }
  // Progress as small cells: the next threshold when it is 10 or less, else 10 cells. Filled cells round the progress.
  const { next } = s.level;
  const n = next !== null && next <= 10 ? next : 10;
  const filled = Math.round((m.pct / 100) * n);
  return (
    <button
      type="button"
      class={`lvl ${m.atMax ? 'max' : ''}`}
      data-cue="ui_click"
      data-cue-next="ui_transition_in"
      title={m.tooltip}
      aria-label={`Level ${m.level}, ${m.name}. Client base ${m.label}. ${m.goal ? `${m.goal.need}: ${m.goal.gain}. ` : ''}Open the levels`}
      onClick={() => {
        openMilestones();
      }}
    >
      <span class="lvl-n">{m.level}</span>
      <span class="hs-col">
        <span class="hs-lab">Level {m.level}</span>
        <span class="lvl-name">{m.name}</span>
      </span>
      <i class="hs-sep" aria-hidden="true" />
      <span class="hs-col lvl-goal">
        {m.goal && (
          <span class="lvl-next">
            <b>{m.goal.need}</b>
            {m.goal.gain === '' ? '' : `: ${m.goal.gain}`}
          </span>
        )}
        <span class="lvl-prog">
          <span class="k-pips" aria-hidden="true">
            {Array.from({ length: n }, (_, i) => (
              <i key={i} class={i < filled ? 'on' : ''} />
            ))}
          </span>
          <span class="lvl-num">
            {m.label}
            {m.atMax ? ' clients' : ''}
          </span>
        </span>
      </span>
      <Icon name="chev" size={13} class="lvl-chev" />
    </button>
  );
}

/** A level's rules as chips: how long clients wait, what they pay and the new kinds of work. */
function RowRules({ r }: { r: levelUi.MilestoneRow }) {
  const pay = r.pay === 'bigger';
  const strict = r.patience === 'stricter';
  return (
    <div class="ms-chips">
      <span
        class="chip"
        title={`Clients wait about ${r.waitS} s${strict ? ': less patient than the level before' : ''}.`}
      >
        <Icon name="clock" size={13} /> Clients wait {r.waitS} s
        {strict && (
          <span class="ms-arrow down" aria-label="stricter">
            &#9660;
          </span>
        )}
      </span>
      <span class="chip" title={`Payouts x${fmtNum(r.payMul, 2)}${pay ? ': bigger than the level before' : ''}.`}>
        <Icon name="dollar" size={13} /> Pay x{fmtNum(r.payMul, 2)}
        {pay && (
          <span class="ms-arrow up" aria-label="bigger">
            &#9650;
          </span>
        )}
      </span>
      {r.newJobs.map((j) => (
        <span class="chip" key={j.id} title={`New clients: ${j.hint}`}>
          <Icon name={j.icon} size={13} /> {j.label}
        </span>
      ))}
    </div>
  );
}

const STATUS_TEXT: Record<levelUi.MilestoneRow['status'], string> = {
  passed: 'Reached',
  current: 'You are here',
  upcoming: 'Not reached yet',
};

function Row({ r }: { r: levelUi.MilestoneRow }) {
  return (
    <li class={`ms-row ${r.status}`} data-level={r.level} aria-current={r.status === 'current' ? 'step' : undefined}>
      <div class="ms-badge" aria-hidden="true">
        {r.status === 'passed' ? <Icon name="check" size={13} /> : r.level}
      </div>
      <div class="ms-main">
        <div class="ms-head">
          <b class="ms-name">{r.name}</b>
          <span class="ms-thr" title="Client base needed for this level">
            {r.threshold === 0 ? 'start' : `${r.threshold} clients`}
          </span>
          <span class="ms-sr">{STATUS_TEXT[r.status]}</span>
        </div>
        {r.status === 'current' && (
          <div class="ms-prog" aria-hidden="true">
            <i style={{ width: `${r.progress * 100}%` }} />
          </div>
        )}
        <RowRules r={r} />
        {r.unlocks.length > 0 && (
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the div and its styles stay
          <div class="ms-unl" role="list" aria-label={`Unlocks at level ${r.level}`}>
            {r.unlocks.map((u) => (
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the span and its styles stay
              <span role="listitem" key={u.id}>
                <UnlockChip u={u} />
              </span>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * The milestone screen: a centred modal with every level as a card. Reached levels are dimmed with a check, the current one
 * is highlighted with its progress, the coming ones show what they unlock. Escape and the backdrop close it; Tab stays inside.
 */
function MilestoneModal({ s, focus }: { s: Snapshot; focus: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const rows = levelUi.milestoneRows(s);
  const target = focus ?? s.level.level;
  useModalFocus(box, list, target);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a pointer shortcut: Escape and the close button do the same by keyboard
    <div
      class="modal-back ms-back k-win-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeMilestones();
        }
      }}
    >
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal */}
      <div ref={box} class="card ms k-win k-plate lit" role="dialog" aria-modal="true" aria-label="Levels">
        <PanelHead
          icon="star"
          title="Levels"
          sub={
            s.level.sandbox
              ? `Everything is open in a sandbox. The rules are those of level ${s.level.level}.`
              : 'Serve clients to grow. Each level opens parts and brings new work.'
          }
          closeLabel="Close levels"
          onClose={closeMilestones}
        />
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the list scrolls: it takes focus so the keyboard can scroll it */}
        <ol class="ms-list k-win-body" ref={list} tabIndex={0} aria-label="All levels">
          {rows.map((r) => (
            <Row key={r.level} r={r} />
          ))}
        </ol>
        <div class="k-foot ms-foot">Later levels are stricter: clients wait less, and pay more.</div>
      </div>
    </div>
  );
}

export function MilestoneScreen({ s }: { s: Snapshot }): JSX.Element | null {
  const m = milestones.value;
  if (!m) {
    return null;
  }
  return <MilestoneModal s={s} focus={m.focus} />;
}
