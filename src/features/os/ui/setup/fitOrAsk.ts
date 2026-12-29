// The presses that fit a part of Parts: a drive or an OS with something to choose opens the "Set up" sheet, and any other part goes in at once.
import { fitParts, install, snapshot } from '@/app/store';
import type { FitPart } from '@/worker/protocol';
import { needsSetup } from './setupModel';
import { asks, openSetup } from './setupOpen';

/** Opens the sheet for this part when there is something to choose. */
function asked(invId: string | undefined, slotId?: string): boolean {
  const s = snapshot.peek(),
    item = s?.inventory.find((i) => i.id === invId);
  if (!s || !item || !needsSetup(item.kind) || !asks(s, { invId: item.id, slotId })) {
    return false;
  }
  openSetup({ invId: item.id, slotId });
  return true;
}

/** Fits these equal parts (a press on Fit). */
export function fitOrAsk(parts: FitPart[]): void {
  if (!asked(parts[0]?.invId, parts[0]?.slotId)) {
    fitParts(parts);
  }
}

/** Fits one part in a place (a drag, or a press on the place). */
export function installOrAsk(invId: string, slotId?: string): void {
  if (!asked(invId, slotId)) {
    install(invId, slotId);
  }
}
