// The head of a rung of the upgrade ladder (`pickerLadder.ts`): what the thing is called, and its tier or its place.

import { BOARD_TIERS, CASE_TIERS, formOf, getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import { getIspSpec, getRouterSpec } from '@/features/network/sim/specs';
import { getSiteOffer } from '@/features/site/sim/siteOffers';
import type { PurchaseSnap } from '@/worker/game/types';
import { RACK_OFFERS } from '../../sim/machineOffers';
import type { PickerKind, RungHead } from './pickerTypes';

function tierOf(kind: PickerKind, id: string): number {
  if (kind === 'board') {
    return formOf(Number(id.slice(5)));
  }
  if (kind === 'case') {
    return Number(id.slice(4));
  }
  return getSpec(id)?.tier ?? getOsSpec(id)?.tier ?? getRouterSpec(id)?.tier ?? getIspSpec(id)?.tier ?? -1;
}

function nameOf(kind: PickerKind, id: string): string {
  if (kind === 'board') {
    return BOARD_TIERS[Number(id.slice(5))]?.name ?? id;
  }
  if (kind === 'case') {
    return CASE_TIERS[Number(id.slice(4))]?.name ?? id;
  }
  const isp = getIspSpec(id);
  const plan = isp ? `${isp.name} plan` : undefined;
  return getSpec(id)?.name ?? getOsSpec(id)?.name ?? getRouterSpec(id)?.name ?? plan ?? id;
}

/** A whole PC, a rack or a server, and a thing for the room have no tier: they have a place. */
export function headOf(kind: PickerKind, id: string, p: PurchaseSnap | undefined): RungHead {
  if (kind === 'pc' || kind === 'rack') {
    const server = RACK_OFFERS.some((o) => o.id === id && !o.brings.rack);
    return { specId: id, name: p?.name ?? id, tier: 0, goesTo: server ? 'rack' : 'room' };
  }
  return kind === 'room'
    ? { specId: id, name: getSiteOffer(id)?.name ?? id, tier: 0, goesTo: 'wall' }
    : { specId: id, name: nameOf(kind, id), tier: tierOf(kind, id) };
}
