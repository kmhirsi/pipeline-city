// What the machine sets before its build (machine3d.ts): the merge, the tiers, the live dies' scene, the radiator and the parts fitted.
import { radiatorSpan } from '@/features/room/render/desk/props/case';
import { COOLER } from '../../layout/layout';
import { radiatorFit, radiatorGrade } from '../../cooler';
import { visualOf } from './keys';
import type { MachineParts, Snapshot } from './types';

/** Where the radiator of a snapshot stands and its form, or null with none fitted (`MachineCore.rad`). */
export function radiatorIn(s: Snapshot | null): MachineParts['rad'] {
  const dev = s?.devices.find((d) => d.kind === 'radiator'),
    span = dev ? radiatorSpan(dev.slot === 'rad-front' ? 'front' : 'top') : null;
  return span && dev
    ? {
        fit: radiatorFit(span, COOLER.x + COOLER.w / 2, radiatorGrade(visualOf(dev.spec))),
        count: span.ids.length,
        span,
      }
    : null;
}

/** What the constructor sets before the build: the merge, the tiers, the live dies' scene, the radiator and the parts fitted. */
export function start(m: MachineParts, s: Snapshot | null, merge: boolean): void {
  m.merged = merge;
  m.tiers = s ? `${s.boardTier}|${s.caseTier}` : '';
  m.chips?.setScene(s);
  m.rad = radiatorIn(s);
  m.devs = s?.devices ?? [];
}
