import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { connectCable, disconnectCable, failPart } from '@/app/commands';
import { selected } from '@/app/hover';
import { ejectKey, formatDrive, plugKey, powerButton, powerCycle, uninstall, uninstallOs } from '@/app/store';
import { inventoryOpen, openShopAt } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
import { installOrAsk } from '@/features/os/ui/setup/fitOrAsk';
import type * as picker from './picker';

type ActionId = picker.PickerAction['id'];

const fail =
  (stage: 'warn' | 'dead' | 'ok') =>
  ({ deviceId }: picker.PickerAction): void => {
    if (deviceId !== undefined) {
      failPart(deviceId, stage);
    }
  };

/** What each button does, for the part or key the action names. */
const RUN: Record<ActionId, (a: picker.PickerAction) => void> = {
  power: () => {
    powerButton();
  },
  powerCycle: () => {
    powerCycle();
  },
  plug: ({ keyId }) => {
    if (keyId !== undefined) {
      plugKey(keyId);
    }
  },
  eject: () => {
    ejectKey();
  },
  uninstall: ({ deviceId, ask }) => {
    if (deviceId !== undefined && deviceId !== '') {
      uninstall(deviceId, ask !== undefined);
    }
  },
  fit: ({ invId, slotId }) => {
    if (invId !== undefined) {
      installOrAsk(invId, slotId);
    }
  },
  uninstallOs: () => {
    uninstallOs(true); // (the button has asked)
  },
  formatDrive: ({ deviceId }) => {
    if (deviceId !== undefined && deviceId !== '') {
      formatDrive(deviceId, true);
    }
  },
  ports: () => {
    openPorts();
  },
  wearPart: fail('warn'),
  killPart: fail('dead'),
  mendPart: fail('ok'),
  plugCable: ({ cable }) => {
    if (cable !== undefined) {
      connectCable(cable);
      // (the card has done its work: the plug is seen to go in, and the guide it stood in for comes back with the next cable)
      selected.value = null;
    }
  },
  unplugCable: ({ cable, off }) => {
    if (cable !== undefined) {
      disconnectCable(cable, off); // (the card stays: it offers to plug the cable in again)
    }
  },
  parts: () => {
    selected.value = null;
    inventoryOpen.value = true;
  },
  shop: ({ specId }) => {
    if (specId !== undefined) {
      openShopAt(specId);
    }
  },
};

/** The actions that wipe a drive take two presses (the first asks, the second does it): what the button asks. */
const CONFIRM: Partial<Record<ActionId, string>> = {
  uninstallOs: 'Really uninstall? The drive is wiped',
  formatDrive: 'Really format? The drive is wiped',
};

const HELP: Partial<Record<ActionId, string>> = {
  ports: 'Which PC gets which clients.',
  formatDrive: 'Writes a fresh filesystem on the drive. Everything on it is lost, datasets too.',
  uninstallOs: 'Takes the OS off its drive and back into Parts. The drive is wiped.',
  fit: 'It lies in Parts: one press puts it in this place.',
  uninstall: 'Takes it out of the machine and into Parts (a processor takes its cooler along).',
  wearPart: 'Sandbox: it starts to fail, halfway to its end.',
  killPart: 'Sandbox: it is dead at once.',
  mendPart: 'Sandbox: it is as good as new.',
  parts: 'You have one that goes here: drag it from Parts.',
  shop: 'Opens the Shop at this part.',
};

export function Action({ a }: { a: picker.PickerAction }): JSX.Element {
  const [armed, setArmed] = useState(false);
  const ask = a.ask ?? CONFIRM[a.id];
  const run = (e: MouseEvent): void => {
    // (the cable's button turns into its opposite: the second click of a double click must not undo the first)
    if (a.cable !== undefined && e.detail > 1) {
      return;
    }
    if (ask !== undefined && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    RUN[a.id](a);
  };
  return (
    <button
      type="button"
      class={a.primary === true || armed ? 'primary' : ''}
      disabled={Boolean(a.why)}
      title={a.why ?? HELP[a.id]}
      onClick={run}
    >
      {armed && ask !== undefined ? ask : a.label}
    </button>
  );
}
