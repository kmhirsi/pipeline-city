/* oxlint-disable import/max-dependencies -- the bar and the shelf compose their buttons, tiles and signals here */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { InventorySnap, Snapshot } from '@/worker/game/game';
import { selected } from '@/app/hover';
import { dragging, highlight, landing, overInventory } from '@/app/interaction';
import { placeHand } from '@/app/placeHand';
import * as uiLogic from '@/core/ui/logic';
import { StatCard } from './StatCard';
import { fitTarget, inventoryKind, inventoryOpen } from '@/core/ui/state';
import { LaptopButton } from '@/features/business/ui/LaptopButton';
import { AlmanacButton, InventoryButton, LogButton, MachineButton, ShopButton } from './DockButtons';
import { Tile } from './InventoryTile';
import { FittedGroups } from './own/Fitted';
import { PlaceButtons } from './own/PlaceButtons';
import { ShelfGroup } from './own/ShelfGroup';
import { shelfTab } from './own/shelfTab';
import { waiting } from './own/waiting';
import { WholeMachines } from './own/WholeMachines';
import { ShelfHead } from './ShelfHead';
import { fitPlan, fittedParts } from './own/own';

/** The dock (bottom centre): the places of the game. The Parts button sits where the shelf opens, so the button and its shelf are never far apart. */
export function InventoryBar({ s }: { s: Snapshot }): JSX.Element {
  return (
    <div class="invbar">
      <div class="dockbar k-plate" role="toolbar" aria-label="Panels">
        <i class="dock-cap" aria-hidden="true" />
        <InventoryButton s={s} />
        <ShopButton />
        <LogButton s={s} />
        <MachineButton />
        <AlmanacButton />
        <LaptopButton s={s} />
        <i class="dock-cap" aria-hidden="true" />
      </div>
    </div>
  );
}

/** How long the pointer rests on a tile before its stats open (a tiny delay: passing over tiles does not flash cards). */
const HOVER_MS = 380;

/** The tile the pointer rested on, and the setter the tiles call. */
function useRestingHover(): [string | null, (id: string | null) => void] {
  const [hover, setHover] = useState<string | null>(null);
  const timerRef = useRef(0);
  const onHover = (id: string | null): void => {
    globalThis.clearTimeout(timerRef.current);
    if (id === null) {
      setHover(null);
    } else {
      timerRef.current = globalThis.setTimeout(() => {
        setHover(id);
      }, HOVER_MS);
    }
  };
  useEffect(
    () => () => {
      globalThis.clearTimeout(timerRef.current);
    },
    [],
  );
  return [hover, onHover];
}

/** The part whose stats show in the side card: the one the pointer rested on, else the selected one. */
function infoPart(s: Snapshot, hover: string | null): InventorySnap | undefined {
  const sel = selected.value;
  const id = hover ?? (sel?.startsWith('inv:') === true ? sel.slice(4) : null);
  return id === null ? undefined : s.inventory.find((x) => x.id === id);
}

function InfoCard({ s, info }: { s: Snapshot; info: InventorySnap }): JSX.Element {
  const picked = selected.value === `inv:${info.id}`;
  const text = info.installable ? 'It fits' : (info.reason ?? 'Nothing to fit it to right now');
  return (
    <aside class={`card inv-info ${picked ? 'picked' : ''}`} aria-label={`${info.name} stats`}>
      <StatCard s={s} specId={info.spec} fit={{ ok: info.installable, text }}>
        {picked && <PlaceButtons s={s} item={info} />}
      </StatCard>
    </aside>
  );
}

/** What the shelf shows: selecting something on the PC narrows it to what fits there; a kind chip narrows it by hand. */
function shelfView(s: Snapshot): { fitLabel: string | null; shown: InventorySnap[] } {
  const fit = fitTarget.value === null ? null : uiLogic.fitFilterFor(fitTarget.value, s);
  const fitting = fit ? s.inventory.filter((it) => uiLogic.fitsFilter(fit, it)) : [];
  if (fit && fitting.length > 0) {
    return { fitLabel: fit.label, shown: fitting };
  }
  const kind = inventoryKind.value;
  return { fitLabel: null, shown: kind === null ? s.inventory : s.inventory.filter((it) => it.kind === kind) };
}

function EmptyShelf(): JSX.Element {
  return (
    <div class="inv-empty mute">
      <div class="inv-group ghost" aria-hidden="true">
        <div class="inv-gname">&nbsp;</div>
        <div class="tile">
          <div class="tart" />
          <span class="tname">&nbsp;</span>
          <span class="tmeta" />
        </div>
      </div>
      <span class="inv-msg">No spare parts. Buy one in the shop.</span>
    </div>
  );
}

/** One tile per stack of identical parts, with its place in the swap queue (0: not queued). */
function stackTile(s: Snapshot, st: uiLogic.Stack<InventorySnap>, onHover: (id: string | null) => void): JSX.Element {
  const at = s.pendingSwaps.findIndex((p) => st.items.some((x) => x.id === p.invId));
  return (
    <Tile
      key={st.spec}
      st={st}
      pulse={st.items.some((x) => highlight.value.includes(`inv:${x.id}`))}
      queued={at + 1}
      queuedId={s.pendingSwaps[at]?.invId}
      waits={new Set(s.pendingSwaps.map((p) => p.invId))}
      plan={fitPlan(s, st.items)}
      active={st.items.some((x) => selected.value === `inv:${x.id}`)}
      onHover={onHover}
    />
  );
}

/** The parts grouped by kind. */
function Groups({
  s,
  shown,
  onHover,
}: {
  s: Snapshot;
  shown: InventorySnap[];
  onHover: (id: string | null) => void;
}): JSX.Element {
  if (s.inventory.length === 0 && waiting.value.length === 0) {
    return <EmptyShelf />;
  }
  return (
    <div class="inv-groups">
      <WholeMachines />
      {uiLogic.inventoryGroups(shown).map((g) => (
        <ShelfGroup key={g.k} kind={g.k}>
          {uiLogic.stackItems(g.items).map((st) => stackTile(s, st, onHover))}
        </ShelfGroup>
      ))}
    </div>
  );
}

/**
 * The inventory shelf: a large glass panel docked at the bottom (or at the right on tall screens, see ui.css), parts
 * grouped by kind. It collapses while a part is being dragged (`dragging` is written by the renderer) and until it is seated
 * (`landing`), so the board is visible for the drop; it keeps its layout space so nothing re-flows under the pointer.
 */
export function InventoryPanel({ s }: { s: Snapshot }): JSX.Element | null {
  const [hover, onHover] = useRestingHover();
  const lifted = dragging.value?.fromBoard === true;
  // a part lifted off the board is dropped on the shelf: it opens, and stays in view
  useEffect(() => {
    if (lifted) {
      inventoryOpen.value = true;
    }
  }, [lifted]);
  if (!inventoryOpen.value) {
    return null;
  }
  const away = (dragging.value?.kind === 'part' || landing.value || placeHand.value !== null) && !lifted;
  const { fitLabel, shown } = shelfView(s);
  // (a part from the board is dropped in Parts)
  const tab = lifted ? 'spare' : shelfTab.value;
  const info = infoPart(s, hover);
  return (
    <section
      class={`inv k-plate lit ${away ? 'away' : ''} ${lifted ? 'drop' : ''} ${lifted && overInventory.value ? 'over' : ''}`}
      data-cue="ui_panel_open"
      aria-label="Inventory"
    >
      {info && !away && <InfoCard s={s} info={info} />}
      <ShelfHead s={s} tab={tab} parts={{ spare: s.inventory, fitted: fittedParts(s) }} fitLabel={fitLabel} />
      {tab === 'fitted' ? (
        <FittedGroups s={s} kind={inventoryKind.value} />
      ) : (
        <Groups s={s} shown={shown} onHover={onHover} />
      )}
    </section>
  );
}
