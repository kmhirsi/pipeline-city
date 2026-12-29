// How high a part stands in its kind: its list price. (Two kinds of processor can share one tier, so the tier does not say which is the better one.)
import { BOARD_TIERS, CASE_TIERS, getSpec } from '@/features/board/sim/specs';
import { ROUTER_SPECS } from '@/features/network/sim/specs';
import { getOsSpec } from '@/features/os/sim/specs';
import { boardId, caseId } from '../pickerKinds';

/** The list price of a thing that goes into the machine or stands next to it; 0 for one it does not know. */
export const rankOf = (spec: string): number =>
  getSpec(spec)?.price ??
  ROUTER_SPECS.find((r) => r.id === spec)?.price ??
  getOsSpec(spec)?.price ??
  BOARD_TIERS.find((_, tier) => boardId(tier) === spec)?.price ??
  CASE_TIERS.find((_, tier) => caseId(tier) === spec)?.price ??
  0;
