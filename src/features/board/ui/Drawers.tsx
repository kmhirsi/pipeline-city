// The drawers on the right edge, of which one is open at a time: the Machine drawer and the "Set up" sheet.
import type { JSX } from 'preact';
import { SetupSheet } from '@/features/os/ui/setup/SetupSheet';
import { MachineDrawer } from './MachineDrawer';

export const Drawers = (): JSX.Element => (
  <>
    <MachineDrawer />
    <SetupSheet />
  </>
);
