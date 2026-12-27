// MOCK (docs/BRAND_CHOICE.md): two parts side by side: their numbers back to back, what the machine says to each, and who is quicker at the player's jobs.
/* oxlint-disable import/max-dependencies -- a mock: it stands on the shop's own parts */
import type { JSX } from 'preact';
import type { BrandId } from '@/core/render/brands';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { JOB_CLASS_LABEL } from '../../progress/leveluiIcons';
import { PartArt } from '../PartArt';
import { statsOf } from '../pickerStats';
import type * as pickerTypes from '../pickerTypes';
import { getSpec } from '@/features/board/sim/specs';
import { priceOf, splitName } from '../shopdata';
import { STAT_HELP } from '../stathelp';
import * as makers from './makers';
import { MakerMark } from './MakerMark';
import * as state from './state';

const fmt = (v: number): string => (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(2));

/** One property of the two parts, back to back from the middle: the better one is lit. */
function Row({ label, icon, a, b, unit = '', low = false, help }: RowIn): JSX.Element {
  const top = Math.max(a, b, 1e-9),
    side = (v: number, other: number): string => {
      const better = low ? v < other : v > other;
      return better ? 'best' : '';
    };
  const text = (v: number): string => (unit === '$' ? fmtMoney(v) : `${fmt(v)}${unit === '' ? '' : ` ${unit}`}`);
  return (
    <div class="bm-row" title={help}>
      <b class={side(a, b)}>{text(a)}</b>
      <i class={`left ${side(a, b)}`}>
        <s style={{ width: `${(a / top) * 100}%` }} />
      </i>
      <span>
        <Icon name={icon} size={12} /> {label}
      </span>
      <i class={side(b, a)}>
        <s style={{ width: `${(b / top) * 100}%` }} />
      </i>
      <b class={side(b, a)}>{text(b)}</b>
    </div>
  );
}
interface RowIn {
  label: string;
  icon: pickerTypes.IconName;
  a: number;
  b: number;
  unit?: string;
  /** Less is better. */
  low?: boolean;
  help?: string | undefined;
}

/** A part's head: its picture, its maker, its name, its price. */
function Head({ id, maker }: { id: string; maker: BrandId }): JSX.Element {
  const { title, detail } = splitName(getSpec(id)?.name ?? id);
  return (
    <header class="bm-head">
      <PartArt id={id} size={190} />
      <div>
        <MakerMark id={maker} h={26} word />
        <h3>{title}</h3>
        <p>{detail}</p>
        <button type="button" class="k-btn primary">
          Buy {fmtMoney(priceOf(id) ?? 0)}
        </button>
      </div>
    </header>
  );
}

/** What the player's machine says to a part, and when to take it. */
function Verdict({ s, id, maker }: { s: Snapshot; id: string; maker: BrandId }): JSX.Element {
  return (
    <section class="bm-verdict">
      <h4>In your PC</h4>
      {makers.fitLines(s, id).map((x) => (
        <p key={x.label} class={x.ok ? 'ok' : 'bad'}>
          <Icon name={x.ok ? 'check' : 'warn'} size={12} /> <span>{x.label}</span> <b>{x.text}</b>
        </p>
      ))}
      <h4>Take it when</h4>
      <p class="take">{makers.takeLine(maker)}</p>
    </section>
  );
}

const isShown = (st: pickerTypes.Stat): boolean => !['tlb', 'speed'].includes(st.key);

/** The numbers: the two sums for the player's jobs first, then the stats that the shop has today. */
function Numbers({ s, a, b }: { s: Snapshot; a: string; b: string }): JSX.Element {
  const sa = makers.scoreFor(s, a),
    sb = makers.scoreFor(s, b),
    isCpu = getSpec(a)?.kind === 'cpu',
    other = statsOf(b);
  return (
    <section class="bm-rows">
      <h4>Your jobs</h4>
      <Row label="One job" icon="clock" a={sa.one} b={sb.one} help="How quickly one job of your mix is done" />
      <Row label="All at once" icon="layers" a={sa.all} b={sb.all} help="The work done with every core or lane busy" />
      <Row
        label="Work for a watt"
        icon="eff"
        a={sa.all / makers.wattsOf(a)}
        b={sb.all / makers.wattsOf(b)}
        help="All at once, for each watt of full load"
      />
      <h4>The part</h4>
      {isCpu && <Row label="Cores" icon="cpu" a={makers.coresOf(a)} b={makers.coresOf(b)} />}
      {statsOf(a)
        .filter((x) => isShown(x))
        .map((x) => (
          <Row
            key={x.key}
            label={x.label}
            icon={x.icon}
            a={x.value}
            b={other.find((o) => o.key === x.key)?.value ?? 0}
            unit={x.unit}
            low={!x.higherIsBetter}
            help={STAT_HELP[x.key]}
          />
        ))}
      <Row label="Price" icon="dollar" a={priceOf(a) ?? 0} b={priceOf(b) ?? 0} unit="$" low />
    </section>
  );
}

/** The player's jobs by their share, and which of the two is quicker at each. */
function Jobs({ s, a, b, names }: { s: Snapshot; a: string; b: string; names: [string, string] }): JSX.Element | null {
  if (getSpec(a)?.kind !== 'cpu') {
    return null;
  }
  return (
    <footer class="bm-jobs">
      <span>Your clients now</span>
      {makers.jobShares(s).map(({ id, pct }) => {
        const va = makers.speedOn(a, id).one,
          vb = makers.speedOn(b, id).one,
          x = Math.max(va, vb) / Math.min(va, vb);
        return (
          <div key={id} style={{ flexGrow: pct }} title={JOB_CLASS_LABEL[id]?.hint}>
            <b>{JOB_CLASS_LABEL[id]?.label ?? id}</b>
            <em>{pct}%</em>
            <small>
              {va > vb ? names[0] : names[1]} {x.toFixed(1)}x
            </small>
          </div>
        );
      })}
    </footer>
  );
}

export function BrandCompare({ s, ids }: { s: Snapshot; ids: readonly string[] }): JSX.Element | null {
  const [a, b] = ids,
    ma = a === undefined ? null : makers.makerOf(a),
    mb = b === undefined ? null : makers.makerOf(b);
  if (a === undefined || b === undefined || ma === null || mb === null) {
    return null;
  }
  const names: [string, string] = [splitName(getSpec(a)?.name ?? a).title, splitName(getSpec(b)?.name ?? b).title];
  return (
    <div class="bm-compare">
      <button
        type="button"
        class="bm-switch bm-back"
        onClick={() => {
          state.comparing.value = false;
        }}
      >
        Back to the list
      </button>
      <div class="bm-heads">
        <Head id={a} maker={ma} />
        <Head id={b} maker={mb} />
      </div>
      <Verdict s={s} id={a} maker={ma} />
      <Numbers s={s} a={a} b={b} />
      <Verdict s={s} id={b} maker={mb} />
      <Jobs s={s} a={a} b={b} names={names} />
    </div>
  );
}
