// The laptop's place in the dock (key 6).

import type { JSX } from 'preact';
import { laptopOpen } from '@/core/ui/state';
import { DockButton } from '@/features/economy/ui/shop/DockButtons';
import type { Snapshot } from '@/worker/game/game';
import { toggleLaptop } from './laptopState';

/** The laptop on the desk: the accounts, marketing and the market. It comes with its first screen (level 4). */
export function LaptopButton({ s }: { s: Snapshot }): JSX.Element | null {
  return s.business ? (
    <DockButton
      n={6}
      icon="laptop"
      label="Laptop"
      name="Laptop"
      title="Laptop: your accounts, your marketing, the market and your servers"
      on={laptopOpen.value}
      hud="laptop"
      run={toggleLaptop}
    />
  ) : null;
}
