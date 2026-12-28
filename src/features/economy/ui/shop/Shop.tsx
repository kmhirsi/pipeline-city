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
import { Showcase } from './Showcase';
import { StatCard } from './StatCard';
import { ShopSides } from './ShopSide';
import { kindOf, sideOf } from './picker';
import type * as pickerTypes from './picker';
import { closeShop, shopFocus, shopOpen } from '@/core/ui/state';
import * as shopData from './shopdata';
import { AllLists } from './choice/AllLists';
import type { ChoiceProps } from './choice/ChoiceList';
import { ChoiceZone } from './choice/ChoiceZone';
import { idsOf, shownLists } from './choice/shopLists';
import { comparing, newCategory } from './choice/state';

export { Gallery } from './Gallery';
export { BuildMode } from '@/features/board/ui/BuildMode';

const TALL_PX = 860;
/** The window has the height for the 3D view beside the numbers. On a low screen the player opens it (`3D view`). */
const isTall = (): boolean => globalThis.innerHeight >= TALL_PX;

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
  const [view3d, setView3d] = useState(isTall);
  const [side, setSide] = useState<pickerTypes.ShopSide | null>(null);
  const shownSide = side ?? sideOf(s);
  const all = open ? shopData.shopFor(s, shownSide) : [];
  const focus = shopFocus.value;
  useShopFocus({ open, focus, s, all, setKind, setPicked, setSide });
  const sections = kind ? all.filter((x) => x.kind === kind) : all;
  const here = shownSide === sideOf(s);
  const lists = shownLists({ s, sections, picked, here, single: kind !== null });
  const flat = idsOf(lists);
  const shown = picked !== null && flat.includes(picked) ? picked : (flat[0] ?? null);
  // (a thing with no 3D view has none to close: Esc closes the shop at once)
  const inView = view3d && shown !== null && shopData.hasModel(kindOf(shown, s));
  useShopKeys({ open, view3d: inView, shown, flat, setView3d, setPicked });
  if (!open) {
    return null;
  }
  const pickKind = (k: shopData.ShopKind | null) => {
    setKind(k);
    newCategory();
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
        <ShopLists zone={{ s, here, shown, setPicked, sides }} lists={lists} one={kind !== null} pickKind={pickKind} />
      }
    />
  );
}

/** The middle of the shop: one category with its filters and its comparison, or all of them one under the other. */
function ShopLists({
  zone,
  lists,
  one,
  pickKind,
}: {
  zone: Omit<ChoiceProps, 'items' | 'view'>;
  lists: ReturnType<typeof shownLists>;
  one: boolean;
  pickKind: (k: shopData.ShopKind | null) => void;
}): JSX.Element {
  const { s, here, shown, setPicked, sides } = zone,
    single = one ? lists[0] : undefined;
  return single === undefined ? (
    <AllLists lists={lists} shown={shown} setPicked={setPicked} pickKind={pickKind} sides={sides} />
  ) : (
    <ChoiceZone
      s={s}
      items={single.section.items}
      view={single.view}
      here={here}
      shown={shown}
      setPicked={setPicked}
      sides={sides}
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
  const isWhole = ['pc', 'rack', 'room'].includes(shownKind ?? ''),
    turntable =
      shown !== null && shown !== '' && view3d && shopData.hasModel(shownKind) ? (
        <Showcase
          specId={shown}
          onClose={() => {
            setView3d(false);
          }}
        />
      ) : null;
  return (
    <aside class="shop-detail">
      {shownKind === 'pc' && <PcOffer />}
      {shownKind === 'rack' && <RackOfferCard id={shown ?? ''} />}
      {shownKind === 'room' && <RoomOffer id={shown ?? ''} />}
      {shown !== null && shown !== '' && !isWhole && (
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
        >
          {turntable}
        </StatCard>
      )}
      {isWhole && turntable}
    </aside>
  );
}
