/* oxlint-disable import/max-dependencies -- the dock leads to every window */
// The dock's destinations (Parts, Shop, Jobs, Machine, Almanac: keys 1 to 5; the Laptop, key 6, is in features/business/ui/LaptopButton.tsx). The overlay switches are in `LensSwitches.tsx`.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { highlight } from '@/app/interaction';
import { Icon } from '@/core/ui/kit/Icons';
import { INVENTORY_ID } from '@/features/tutorial/ui/tutorial';
import { almanacOpen, toggleAlmanac } from '@/features/jobs/ui/almanacState';
import { jobsHere } from '@/features/jobs/ui/window/jobsHere';
import { logOpen, toggleLog } from '@/core/ui/panels/logState';
import { inventoryOpen, machineTab, shopOpen, toggleInventory, toggleMachine, toggleShop } from '@/core/ui/state';
import { contractsNeedYou } from '../contracts/contractsState';
import { waiting } from './own/waiting';
// (the centre window slot: the effect of this module keeps one window open)
import { shutWindows, windowOpen } from './windowSlot';

type IconId = Parameters<typeof Icon>[0]['name'];

interface DockItem {
  /** The digit key that opens it (`DockKeys`). */
  n: number;
  icon: IconId;
  label: string;
  name: string;
  title: string;
  on: boolean;
  pulse?: boolean;
  hud?: string;
  badge?: number;
  run: () => void;
}

/** One destination of the dock: its key, its icon, its word and (some) a count. */
export function DockButton({
  n,
  icon,
  label,
  name,
  title,
  on,
  pulse = false,
  hud,
  badge = 0,
  run,
}: DockItem): JSX.Element {
  return (
    <button
      type="button"
      class={`invbtn ${on ? 'on' : ''} ${pulse && !on ? 'pulse' : ''}`}
      data-cue="ui_click"
      data-hud={hud}
      data-key={n}
      aria-pressed={on}
      aria-label={name}
      aria-keyshortcuts={String(n)}
      title={`${title} (${n})`}
      onClick={run}
    >
      <kbd class="k-kbd s" aria-hidden="true">
        {n}
      </kbd>
      <Icon name={icon} size={22} />
      <span class="invbtn-lab">{label}</span>
      {badge > 0 && <b class="k-badge count">{badge}</b>}
    </button>
  );
}

/** Parts: opens or shuts the shelf. A centre window covers the shelf, so a press then shuts the window and shows the shelf. */
function pressParts(): void {
  if (windowOpen()) {
    shutWindows();
    inventoryOpen.value = true;
    return;
  }
  toggleInventory();
}

/** The spare parts (the shelf above the dock). Pulses while a tutorial step asks for the inventory or one of its parts. */
export function InventoryButton({ s }: { s: Snapshot }): JSX.Element {
  const n = s.inventory.length + waiting.value.length;
  return (
    <DockButton
      n={1}
      icon="box"
      label="Parts"
      name={`Inventory, ${n} ${n === 1 ? 'part' : 'parts'}`}
      title="Parts: the spare parts and machines you own. Drag them to their place."
      on={inventoryOpen.value && !windowOpen()}
      pulse={highlight.value.some((t) => t === INVENTORY_ID || t.startsWith('inv:'))}
      badge={n}
      run={pressParts}
    />
  );
}

/** The shop: every item in the game, with prices. */
export function ShopButton(): JSX.Element {
  return (
    <DockButton
      n={2}
      icon="shop"
      label="Shop"
      name="Shop"
      title="Shop: everything you can buy"
      on={shopOpen.value}
      pulse={highlight.value.includes('hud:shop')}
      hud="shop"
      run={toggleShop}
    />
  );
}

/** The jobs: the ones under way and the ones that ended, with where each one's time went. */
export function LogButton({ s }: { s: Snapshot }): JSX.Element {
  return (
    <DockButton
      n={3}
      icon="list"
      label="Jobs"
      name={contractsNeedYou.value ? 'Job log, a contract needs you' : 'Job log'}
      title={`Jobs: the jobs under way, the contracts, and the jobs that ended${contractsNeedYou.value ? '. A contract needs you' : ''}`}
      on={logOpen.value}
      pulse={contractsNeedYou.value}
      hud="joblog"
      badge={jobsHere(s)}
      run={toggleLog}
    />
  );
}

/** The machine: its speed, power, network and trace, in one drawer. */
export function MachineButton(): JSX.Element {
  return (
    <DockButton
      n={4}
      icon="gauge"
      label="Machine"
      name="Machine"
      title="Machine: how it runs, its power, its network and its trace"
      on={machineTab.value !== null}
      hud="machine"
      run={pressMachine}
    />
  );
}

/** Machine: opens or shuts the drawer. A centre window lies over the drawer, so a press then shuts the window and shows the drawer. */
function pressMachine(): void {
  if (!windowOpen()) {
    toggleMachine();
    return;
  }
  shutWindows();
  if (machineTab.value === null) {
    toggleMachine();
  }
}

/** The almanac: every kind of job, what it needs, its code and how to do it better. */
export function AlmanacButton(): JSX.Element {
  return (
    <DockButton
      n={5}
      icon="book"
      label="Almanac"
      name="Almanac"
      title="Almanac: every kind of job, its code and how to do it better"
      on={almanacOpen.value}
      hud="almanac"
      run={toggleAlmanac}
    />
  );
}
