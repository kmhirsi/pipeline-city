// The way of the jobs, drawn: four steps from the door to the pay, the slow one in amber, with the jobs that stand in each.
import type { JSX } from 'preact';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { Art, KindArt, Token } from './art';
import type * as pictures from './art';
import { fmtLeft, fmtShort, nameOf } from './names';
import type * as way from './way';

/** So many jobs fit in a step as tiles (free places fill two rows at most), and so many as rows. */
const TILES = 15;
const WITH_FREE = 10;
const ROWS = 3;

interface StageProps {
  art: pictures.ArtName;
  name: string;
  note: string;
  count: number | string;
  slow?: boolean;
  children: JSX.Element | null | (JSX.Element | null)[];
}

function Stage({ art, name, note, count, slow = false, children }: StageProps): JSX.Element {
  return (
    <section class={`jw-stage${slow ? ' slow' : ''}`} aria-label={name}>
      <header>
        <span class="jw-plate">
          <Art name={art} />
        </span>
        <span class="jw-name">
          <b class="jw-step">{name}</b>
          <span class="jw-note">{note}</span>
        </span>
        <strong class={`jw-count${typeof count === 'string' ? ' money' : ''}`}>{count}</strong>
      </header>
      <div class="jw-hold">{children}</div>
    </section>
  );
}

/** One tile for each job; the ones that do not fit are a number. `free`: places that are empty, drawn after the jobs; the tooltip has their number. */
function Tiles({ kinds, free = 0 }: { kinds: readonly string[]; free?: number }): JSX.Element {
  const show = kinds.length > TILES ? kinds.slice(0, TILES - 1) : kinds,
    empty = Math.max(0, Math.min(free, WITH_FREE - show.length));
  return (
    <div class="jw-tokens" title={free > 0 ? `${free} free ${free === 1 ? 'place' : 'places'}` : undefined}>
      {show.map((kind, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- the tiles have no state: a place in the line is what a tile stands for
        <Token key={i} kind={kind} />
      ))}
      {kinds.length > show.length && <span class="jw-token more">+{kinds.length - show.length}</span>}
      {Array.from({ length: empty }, (_, i) => (
        <span key={`free${i}`} class="jw-token free" />
      ))}
    </div>
  );
}

function timeOf(r: way.Running): string {
  if (r.left !== undefined) {
    return `${fmtLeft(Math.max(1, r.left))} left`;
  }
  return r.ran === undefined ? '' : fmtTicks(r.ran);
}

function Run({ r }: { r: way.Running }): JSX.Element {
  return (
    <div class="jw-row runs" title={r.left === undefined ? 'How long it has run' : 'By the time of your last ones'}>
      <KindArt kind={r.kind} />
      <span class="nm">{nameOf(r.kind)}</span>
      <span class="v">{timeOf(r)}</span>
      <i class="jw-bar">
        <u style={{ width: `${(r.share ?? 0) * 100}%` }} />
      </i>
    </div>
  );
}

const Runs = ({ list }: { list: readonly way.Running[] }): JSX.Element =>
  list.length > ROWS ? (
    <Tiles kinds={list.map((r) => r.kind)} />
  ) : (
    <div>
      {list.map((r) => (
        <Run key={r.id} r={r} />
      ))}
    </div>
  );

const Paid = ({ list }: { list: way.Way['paid'] }): JSX.Element => (
  <div>
    {list.map((e) => (
      <div class="jw-row" key={`${e.id}-${e.end}`}>
        <KindArt kind={e.type} />
        <span class="nm">{nameOf(e.type)}</span>
        <span class="v ok">+{fmtMoney(e.payout)}</span>
      </div>
    ))}
  </div>
);

export function Stages({ w }: { w: way.Way }): JSX.Element {
  const each = (id: way.StageId): string => (w.each ? `${fmtTicks(w.each[id])} each` : 'now');
  return (
    <div class="jw-way">
      <Stage art="door" name="At the door" note={each('door')} count={w.door.length} slow={w.slow === 'door'}>
        <Tiles kinds={w.door} />
      </Stage>
      <Stage
        art="line"
        name="In line"
        note={w.hasLine ? each('line') : 'needs an OS'}
        count={w.line.length}
        slow={w.slow === 'line'}
      >
        <Tiles kinds={w.line} free={w.freePlaces} />
      </Stage>
      <Stage art="cpu" name="Running" note={each('run')} count={w.run.length} slow={w.slow === 'run'}>
        <Runs list={w.run} />
      </Stage>
      <Stage art="paid" name="Paid" note="a minute" count={fmtShort(w.perMinute)}>
        <Paid list={w.paid} />
      </Stage>
    </div>
  );
}
