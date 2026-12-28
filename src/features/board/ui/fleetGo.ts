// The button of the fleet strip: it goes to the machine that needs the player, and once there to what the machine lacks.
import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { fleetTarget, goToTarget } from '@/core/ui/logicFleet';
import { osNeeds } from '@/core/ui/logicPlain';
import { goTo } from '@/features/jobs/ui/window/goTo';

export function goOrFix(): void {
  const s = snapshot.peek(),
    kind = s && fleetTarget.peek()?.id === machinesView.peek().inView ? osNeeds(s) : null;
  if (kind === null) {
    goToTarget();
  } else {
    goTo({ goal: { to: 'shop', kind }, machine: null });
  }
}
