// MOCK (docs/BRAND_CHOICE.md): one category of the shop with more than one maker: the filters, the parts under their maker, and the row of the two to compare.
/* oxlint-disable import/max-dependencies -- a mock: it stands on the shop's own parts */
import type { ComponentChildren, JSX } from 'preact';
import * as brands from '@/core/render/brands';
import { Icon } from '@/core/ui/kit/Icons';
import type { Snapshot } from '@/worker/game/game';
import { PartArt } from '../PartArt';
import { Rung } from '../PickerRung';
import type { LadderStep } from '../picker';
import type { IconName } from '../pickerTypes';
import { shortName } from '../pickerText';
import * as shopData from '../shopdata';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the mock
import './brandmock.css';
import * as makers from './makers';
import { MakerMark } from './MakerMark';
import * as state from './state';

interface ListProps {
  s: Snapshot;
  section: shopData.ShopSection;
  shown: string | null;
  setPicked: (id: string) => void;
}

/** A maker with this many parts or fewer shares a row with the next short one, over the long lists. */
const SHORT = 2;

const fits = (s: Snapshot, id: string): boolean => makers.fitLines(s, id).every((x) => x.ok);

/** One switch of the list, on or off. */
interface SwitchProps {
  on: boolean;
  icon: IconName;
  flip: () => void;
  children: ComponentChildren;
}
function Switch({ on, icon, flip, children }: SwitchProps): JSX.Element {
  return (
    <button type="button" class={`bm-switch ${on ? 'on' : ''}`} aria-pressed={on} onClick={flip}>
      <Icon name={icon} size={12} /> {children}
    </button>
  );
}

/** The maker's chips, and the two switches of the list. */
function Filters({ all, older }: { all: { id: brands.BrandId; n: number }[]; older: number }): JSX.Element {
  const on = state.makerFilter.value;
  return (
    <div class="bm-filters">
      <span class="k-seg bm-makers">
        <button
          type="button"
          class={on === null ? 'on' : ''}
          onClick={() => {
            state.makerFilter.value = null;
          }}
        >
          All makers
        </button>
        {all.map(({ id, n }) => (
          <button
            type="button"
            key={id}
            class={on === id ? 'on' : ''}
            aria-label={brands.BRANDS[id].word}
            onClick={() => {
              state.makerFilter.value = on === id ? null : id;
            }}
          >
            <MakerMark id={id} h={15} word /> <em>{n}</em>
          </button>
        ))}
      </span>
      <Switch on={state.onlyFits.value} icon="check" flip={state.flipFits}>
        Works in my PC
      </Switch>
      {older > 0 && (
        <Switch on={state.showOlder.value} icon="down" flip={state.flipOlder}>
          {older} weaker than yours
        </Switch>
      )}
    </div>
  );
}

/** What a tile says besides its name: the best of the list at something. */
interface Best {
  one: string | undefined;
  all: string | undefined;
  watt: string | undefined;
}

function bestOf(s: Snapshot, items: LadderStep[]): Best {
  const open = items.filter((x) => x.state !== 'level' && makers.doesJobs(x.specId) && fits(s, x.specId));
  const top = (score: (id: string) => number): string | undefined =>
    open.toSorted((a, b) => score(b.specId) - score(a.specId))[0]?.specId;
  return {
    one: top((id) => makers.scoreFor(s, id).one),
    all: top((id) => makers.scoreFor(s, id).all),
    watt: top((id) => makers.scoreFor(s, id).all / makers.wattsOf(id)),
  };
}

function Tags({ id, best }: { id: string; best: Best }): JSX.Element {
  return (
    <span class="bm-tags">
      {best.one === id && <b title="The quickest at one job of your mix">Quickest job</b>}
      {best.all === id && <b title="The most jobs of your mix at once">Most work</b>}
      {best.watt === id && <b title="The most work for each watt">Least power</b>}
    </span>
  );
}

function Tile({ s, step, best, shown, setPicked }: Omit<ListProps, 'section'> & { step: LadderStep; best: Best }) {
  const id = step.specId,
    on = state.marked.value.includes(id),
    bad = makers.fitLines(s, id).find((x) => !x.ok);
  return (
    <div class={`bm-tile ${on ? 'marked' : ''}`}>
      <Rung step={step} picked={id === shown} onPick={setPicked} head={makers.factOf(id)} />
      <Tags id={id} best={best} />
      {bad !== undefined && (
        <span class="bm-no" title={`${bad.label}: ${bad.text}`}>
          <Icon name="warn" size={10} /> {bad.label}
        </span>
      )}
      <button
        type="button"
        class="bm-cmp"
        aria-pressed={on}
        onClick={() => {
          state.mark(id);
        }}
      >
        <Icon name={on ? 'check' : 'gauge'} size={11} /> Compare
      </button>
    </div>
  );
}

/** The two that were marked, and the button that opens the comparison. */
function Tray({ items }: { items: LadderStep[] }): JSX.Element | null {
  const two = state.marked.value;
  if (two.length === 0) {
    return null;
  }
  const slot = (id: string | undefined): JSX.Element =>
    id === undefined ? (
      <span class="bm-slot empty">Mark one more part</span>
    ) : (
      <span class="bm-slot">
        <PartArt id={id} size={52} />
        <span>{shortName(items.find((x) => x.specId === id)?.name ?? id)}</span>
      </span>
    );
  return (
    <div class="bm-tray">
      {slot(two[0])}
      <em>against</em>
      {slot(two[1])}
      <button
        type="button"
        class="k-btn primary"
        disabled={two.length < 2}
        onClick={() => {
          state.comparing.value = true;
        }}
      >
        Compare
      </button>
    </div>
  );
}

/** A maker's parts under its mark and the line that says what it stands for. */
function Group({ id, short, children }: { id: brands.BrandId; short: boolean; children: JSX.Element[] }): JSX.Element {
  return (
    <section class={`shop-sec bm-group ${short ? 'short' : ''}`} aria-label={brands.BRANDS[id].word}>
      <header>
        <MakerMark id={id} h={22} word />
        <p>{makers.makerLine(id)}</p>
      </header>
      <div class="rungs">{children}</div>
    </section>
  );
}

export function BrandList({ s, section, shown, setPicked }: ListProps): JSX.Element {
  const { items, kind } = section,
    fitted = shopData.currentSpecFor(s, kind),
    isOlder = (x: LadderStep): boolean => makers.outgrown(x.specId, fitted),
    ids = [...new Set(items.flatMap((x) => makers.makerOf(x.specId) ?? []))],
    seen = items
      .filter((x) => state.showOlder.value || !isOlder(x))
      .filter((x) => !state.onlyFits.value || fits(s, x.specId)),
    groups = ids
      .filter((id) => state.makerFilter.value === null || state.makerFilter.value === id)
      .map((id) => ({ id, tiles: seen.filter((x) => makers.makerOf(x.specId) === id) }))
      .filter((g) => g.tiles.length > 0)
      .toSorted((a, b) => Number(b.tiles.length <= SHORT) - Number(a.tiles.length <= SHORT)),
    best = bestOf(s, items);
  return (
    <div class="shop-list bm-list">
      <Filters
        all={ids.map((id) => ({ id, n: items.filter((x) => makers.makerOf(x.specId) === id).length }))}
        older={items.filter((x) => isOlder(x)).length}
      />
      <div class="bm-scroll">
        {groups.map(({ id, tiles }) => (
          <Group key={id} id={id} short={tiles.length <= SHORT && groups.length > 1}>
            {tiles.map((x) => (
              <Tile key={x.specId} s={s} step={x} best={best} shown={shown} setPicked={setPicked} />
            ))}
          </Group>
        ))}
      </div>
      <Tray items={items} />
    </div>
  );
}
