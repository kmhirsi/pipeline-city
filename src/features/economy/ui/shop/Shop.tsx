/* oxlint-disable import/max-dependencies -- the shop joins its zones: the rail, the tiles, the 3D view, the stat card and the hooks */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { useShopFocus, useShopKeys } from './shopHooks';
import type { Snapshot } from '@/worker/game/game';
import { nameInView, several } from '@/app/machinesView';
import { fmtMoney } from '@/core/ui/logic';
import { Icon } from '@/core/ui/kit/Icons';
import { PanelHead } from '@/core/ui/kit/Panel';
import { PcOffer } from './PcOffer';
import { RackOfferCard } from './RackOffer';
import { RoomOffer } from './RoomOffer';
import { Rung } from './PickerRung';
import { Showcase } from './Showcase';
import { StatCard } from './StatCard';
import { ShopSides } from './ShopSide';
import { kindOf, sideOf } from './picker';
import type * as pickerTypes from './picker';
import { closeShop, shopFocus, shopOpen } from '@/core/ui/state';
import * as shopData from './shopdata';
import { BRAND_MOCK } from '@/features/board/sim/specs';
import { BrandZone } from './brandmock/BrandZone';
import { comparing } from './brandmock/state';

export { Gallery } from './Gallery';
export { BuildMode } from '@/features/board/ui/BuildMode';

/**
 * The shop: every item the game sells. Three zones that never move: the category rail on the left, the items of the chosen category as
 * the same tiles as the upgrade ladder in the middle, and the part you picked on the right, as a 3D model you can turn and zoom with its stat
 * bars under it. The tiles show how the game treats each item: owned, buyable, too expensive, refused by the board, locked by level, or outgrown.
 * Arrow keys move the pick; Esc closes the 3D view first, then the shop.
 */

export function Shop({ s }: { s: Snapshot }): JSX.Element | null {
  const open = shopOpen.value;
  const [kind, setKind] = useState<shopData.ShopKind | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [view3d, setView3d] = useState(true);
  const [side, setSide] = useState<pickerTypes.ShopSide | null>(null);
  const shownSide = side ?? sideOf(s);
  const all = open ? shopData.shopFor(s, shownSide) : [];
  const focus = shopFocus.value;
  useShopFocus({ open, focus, s, all, setKind, setPicked, setView3d, setSide });
  const sections = kind ? all.filter((x) => x.kind === kind) : all;
  const flat = sections.flatMap((x) => x.items.map((i) => i.specId));
  const shown = picked !== null && flat.includes(picked) ? picked : (flat[0] ?? null);
  useShopKeys({ open, view3d, shown, flat, setView3d, setPicked });
  if (!open) {
    return null;
  }
  const pickKind = (k: shopData.ShopKind | null) => {
    setKind(k);
    setPicked(null);
  };
  const sides = shopData.sellsServers(s) ? (
    <ShopSides
      side={shownSide}
      pick={(x) => {
        setSide(x);
        pickKind(null);
      }}
    />
  ) : null;
  return (
    <ShopLayout
      s={s}
      kind={kind}
      all={all}
      shown={shown}
      view3d={view3d}
      setView3d={setView3d}
      pickKind={pickKind}
      list={
        BRAND_MOCK && kind !== null && sections[0] !== undefined ? (
          <BrandZone s={s} section={sections[0]} shown={shown} setPicked={setPicked} />
        ) : (
          <ShopList sections={sections} shown={shown} setPicked={setPicked} sides={sides} />
        )
      }
    />
  );
}

function ShopLayout({
  s,
  kind,
  all,
  list,
  shown,
  view3d,
  setView3d,
  pickKind,
}: {
  s: Snapshot;
  kind: shopData.ShopKind | null;
  all: ReturnType<typeof shopData.shopFor>;
  list: JSX.Element;
  shown: string | null;
  view3d: boolean;
  setView3d: (v: boolean) => void;
  pickKind: (k: shopData.ShopKind | null) => void;
}) {
  const shownKind = shown !== null && shown !== '' ? kindOf(shown, s) : null;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a pointer shortcut: Escape and the close button do the same by keyboard
    <div
      class="modal-back shop-back k-win-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeShop();
        }
      }}
    >
      <div
        class="card shop k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label="Shop"
      >
        <ShopHead s={s} all={all} />
        <div class="shop-body k-win-body">
          <ShopRail kind={kind} all={all} pickKind={pickKind} />
          {list}
          <ShopDetail s={s} shown={shown} shownKind={shownKind} view3d={view3d} setView3d={setView3d} />
        </div>
      </div>
    </div>
  );
}

/** The Shop's title bar: its name, the line under it and the close button. */
function ShopHead({ s, all }: { s: Snapshot; all: ReturnType<typeof shopData.shopFor> }) {
  return (
    <PanelHead
      icon="shop"
      title="Shop"
      sub={shopSub(all, s.sandbox, s.money)}
      closeLabel="Close shop"
      onClose={closeShop}
    />
  );
}

/** The line under the Shop's title: how many parts it sells, and what the player can spend. */
function shopSub(all: ReturnType<typeof shopData.shopFor>, sandbox: boolean, money: number): string {
  const n = all.reduce((sum, sec) => sum + sec.items.length, 0);
  return `${n} parts${several.value ? `, for ${nameInView.value}` : ''} · ${sandbox ? 'every part is free' : `you have ${fmtMoney(money)}`}`;
}

function ShopRail({
  kind,
  all,
  pickKind,
}: {
  kind: shopData.ShopKind | null;
  all: ReturnType<typeof shopData.shopFor>;
  pickKind: (k: shopData.ShopKind | null) => void;
}) {
  return (
    <nav class="shop-rail" aria-label="Category">
      <button
        type="button"
        class={kind === null ? 'on' : ''}
        aria-pressed={kind === null}
        onClick={() => {
          pickKind(null);
        }}
      >
        <Icon name="grid" size={13} /> <span>All</span>
      </button>
      {all.map((x) => (
        <button
          type="button"
          key={x.kind}
          class={kind === x.kind ? 'on' : ''}
          aria-pressed={kind === x.kind}
          onClick={() => {
            pickKind(kind === x.kind ? null : x.kind);
          }}
        >
          <Icon name={x.icon} size={13} /> <span>{x.label}</span> <em>{x.items.length}</em>
        </button>
      ))}
    </nav>
  );
}

function ShopList({
  sections,
  shown,
  setPicked,
  sides,
}: {
  sections: ReturnType<typeof shopData.shopFor>;
  shown: string | null;
  setPicked: (id: string) => void;
  sides: JSX.Element | null;
}) {
  return (
    <div class="shop-list">
      {sides}
      {sections.map((sec) => (
        <section key={sec.kind} class="shop-sec" aria-label={sec.label}>
          <h3>
            <Icon name={sec.icon} size={13} /> {sec.label}
          </h3>
          <div class="rungs">
            {sec.items.map((r) => (
              <Rung key={r.specId} step={r} picked={r.specId === shown} onPick={setPicked} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ShopDetail({
  s,
  shown,
  shownKind,
  view3d,
  setView3d,
}: {
  s: Snapshot;
  shown: string | null;
  shownKind: ReturnType<typeof kindOf>;
  view3d: boolean;
  setView3d: (v: boolean) => void;
}) {
  if (comparing.value) {
    return null;
  }
  return (
    <aside class="shop-detail">
      {shown !== null && shown !== '' && view3d && shopData.hasModel(shownKind) && (
        <Showcase
          specId={shown}
          onClose={() => {
            setView3d(false);
          }}
        />
      )}
      {shownKind === 'pc' && <PcOffer />}
      {shownKind === 'rack' && <RackOfferCard id={shown ?? ''} />}
      {shownKind === 'room' && <RoomOffer id={shown ?? ''} />}
      {shown !== null && shown !== '' && !['pc', 'rack', 'room'].includes(shownKind ?? '') && (
        <StatCard
          s={s}
          specId={shown}
          onPreview={
            view3d
              ? undefined
              : () => {
                  setView3d(true);
                }
          }
        />
      )}
    </aside>
  );
}
