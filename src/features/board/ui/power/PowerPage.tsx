// The Power tab of the Machine window: is there enough power, what uses it, the room's circuits, and the bill. The rare numbers fold.
import type { JSX } from 'preact';
import { siteView } from '@/app/siteView';
import { Say } from '@/core/ui/kit/say/Say';
import { VrmFold } from '@/core/ui/panels/StatsVrm';
import { roomPowerOpen } from '@/core/ui/state';
import { BillDetails } from '@/features/economy/ui/progress/PowerBill';
import { goTo, nextIn } from '@/features/jobs/ui/window/goTo';
import { RoomBrief } from '@/features/site/ui/RoomBrief';
import { powerSay, usesOf } from './powerModel';
import { Supply, Uses } from './powerParts';

type Snap = Parameters<typeof BillDetails>[0]['s'];

export function PowerPage({ s }: { s: Snap }): JSX.Element {
  const { tone, head, text, go } = powerSay(s, siteView.value),
    // (a part has a button only while the player can have it: the same answer as the next step)
    isOpen = go !== null && (go.to === 'room' || nextIn(s)(go.to) === 'now');
  return (
    <div class="stats">
      <Say
        tone={tone}
        head={head}
        text={text}
        label={isOpen ? go.label : null}
        go={() => {
          if (go?.to === 'room') {
            roomPowerOpen.value = true;
          } else if (go) {
            goTo({ goal: { to: 'shop', kind: go.to }, machine: null });
          }
        }}
      />
      {s.power.budgetW > 0 && <Supply power={s.power} />}
      {s.powered && <Uses uses={usesOf(s)} />}
      <RoomBrief />
      <BillDetails s={s} />
      <VrmFold s={s} />
    </div>
  );
}
