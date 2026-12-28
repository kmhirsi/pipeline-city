import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { failPart } from '@/app/commands';
import { ejectKey, formatDrive, install, plugKey, powerButton, powerCycle, uninstall, uninstallOs } from '@/app/store';
import { openShopAt } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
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
      install(invId, slotId);
    }
  },
  shop: ({ kind }) => {
    openShopAt(kind ?? '');
  },
  uninstallOs: () => {
    uninstallOs();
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
  shop: 'Shows every part of this kind.',
  uninstall: 'Takes it out of the machine and into Parts (a processor takes its cooler along).',
  wearPart: 'Sandbox: it starts to fail, halfway to its end.',
  killPart: 'Sandbox: it is dead at once.',
  mendPart: 'Sandbox: it is as good as new.',
};

export function Action({ a }: { a: picker.PickerAction }): JSX.Element {
  const [armed, setArmed] = useState(false);
  const ask = a.ask ?? CONFIRM[a.id];
  const run = (): void => {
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
