// The windows of a PC, each shut until something opens it: the Machine drawer, the OS window, and the port table that shares the clients out between PCs, the room's power, and the places for what is in the hand.
import type { JSX } from 'preact';
import { inView } from '@/app/machinesView';
import { CopyWindow } from '@/features/economy/ui/copy/CopyWindow';
import { SellWindow } from '@/features/economy/ui/whole/SellWindow';
import { PortTable } from '@/features/network/ui/PortTable';
import { PlaceBar } from '@/features/room/ui/place/PlaceBar';
import { RoomPower } from '@/features/site/ui/RoomPower';
import { OsModal } from '@/features/os/ui/OsPanel';
import { FleetBar } from './FleetBar';
import { MachineDrawer } from './MachineDrawer';

export function PcWindows(): JSX.Element {
  return (
    <>
      <FleetBar />
      <MachineDrawer />
      {/* (its open question is of one machine: the next one starts over) */}
      <OsModal key={inView.value} />
      <PortTable />
      <CopyWindow />
      <SellWindow />
      <RoomPower />
      <PlaceBar />
    </>
  );
}
