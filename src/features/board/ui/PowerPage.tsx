// The Power tab of the Machine drawer: the circuits of the room in short, the bill, the power supply and the regulators.
import type { JSX } from 'preact';
import { PowerLoad } from '@/core/ui/panels/Stats';
import { VrmFold } from '@/core/ui/panels/StatsVrm';
import { BillDetails } from '@/features/economy/ui/progress/PowerBill';
import { RoomBrief } from '@/features/site/ui/RoomBrief';

export function PowerPage({ s }: Parameters<typeof BillDetails>[0]): JSX.Element {
  return (
    <div class="stats">
      <RoomBrief />
      <BillDetails s={s} />
      <PowerLoad power={s.power} />
      <VrmFold s={s} />
    </div>
  );
}
