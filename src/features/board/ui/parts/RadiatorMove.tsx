// The radiator to the front or the top of the case: how hot each thing gets in both places, and the press that moves it (docs/UI.md "The Machine window"). The Parts tab
// and the radiator's card show it.
import type { JSX } from 'preact';
import { cancelSwap, moveRadiator, snapshot } from '@/app/store';
import type { Snapshot } from '@/worker/game/types';
import { heatOfSnapshot } from '../../sim/heat/read';
import { fittedRadiator, mountFan } from '../../sim/board';
import { otherSide, sideRefusal, withRadiatorAt } from '../../sim/radiatorMove';
import { degrees, heatRows } from './partsGain';
import { useHeat } from './useHeat';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the tab and of the block on the card
import './parts.css';

type Side = Parameters<typeof otherSide>[0];
type HeatIn = ReturnType<typeof heatOfSnapshot>;

const upper = (x: string): string => `${x.charAt(0).toUpperCase()}${x.slice(1)}`;

/** The heat of each thing at both sides, as a table. */
function Both({ from, side, to }: { from: HeatIn; side: Side; to: Side }): JSX.Element {
  const now = useHeat(from, from.airC),
    then = useHeat({ board: withRadiatorAt(from.board, to), cables: from.cables }, from.airC),
    rows = now && then ? heatRows(now, then) : [];
  if (now === null || then === null) {
    return <p class="mp-say">The power supply cannot hold full load, so there is no heat to compare.</p>;
  }
  return (
    <table class="mp-heat" aria-busy={rows.length === 0}>
      <thead>
        <tr>
          <th scope="col">At full load</th>
          <th scope="col">{upper(side)}, now</th>
          <th scope="col">{upper(to)}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const more = Math.round(r.after) - Math.round(r.now),
            tone = more < 0 ? 'good' : 'bad';
          return (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{degrees(r.now)}</td>
              <td class={more === 0 ? '' : tone}>{degrees(r.after)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** What the fans do after the move. */
function fansSay({ board }: HeatIn, to: Side): string {
  const there = fittedRadiator(withRadiatorAt(board, to)),
    fans = there?.mounts.filter((m) => mountFan(board, m)).length ?? 0;
  return fans === 0
    ? `Every fan stays where it is. There is no fan at the ${to} yet: the radiator cools little without one.`
    : `Every fan stays where it is. ${fans === 1 ? 'The fan' : `The ${fans} fans`} at the ${to} then ${fans === 1 ? 'cools' : 'cool'} the radiator.`;
}

/** The press that moves it; while the move waits for the job, the one that takes it back. */
function Press({ s, to }: { s: Snapshot; to: Side }): JSX.Element {
  const waits = s.pendingSwaps.find((p) => p.side !== undefined);
  return waits ? (
    <button
      type="button"
      class="k-btn sm"
      data-cue="ui_back"
      onClick={() => {
        cancelSwap(waits.invId);
      }}
    >
      Undo the move
    </button>
  ) : (
    <button
      type="button"
      class="k-btn sm primary"
      data-cue="ui_confirm"
      title={s.powered ? 'It goes off for a moment, after the job at work, and starts by itself' : undefined}
      onClick={() => {
        moveRadiator(to);
      }}
    >
      Move to the {to}
    </button>
  );
}

export function RadiatorMove(): JSX.Element | null {
  const s = snapshot.value,
    from = s && heatOfSnapshot(s),
    rad = from && fittedRadiator(from.board);
  if (!s || !from || !rad) {
    return null;
  }
  const to = otherSide(rad.side),
    no = sideRefusal(from.board, to);
  if (no !== null) {
    return (
      <div class="mp-move">
        <p class="mp-say">{no}</p>
        <button type="button" class="k-btn sm" disabled title={no}>
          Move to the {to}
        </button>
      </div>
    );
  }
  return (
    <div class="mp-move">
      <Both from={from} side={rad.side} to={to} />
      <p class="mp-say">{fansSay(from, to)}</p>
      <Press s={s} to={to} />
    </div>
  );
}
