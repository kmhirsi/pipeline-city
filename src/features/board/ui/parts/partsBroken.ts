// Why a machine with another part in it would not work, by the answers of the shop (`choice/fit.ts`) and the rules of the board. Pure.
import { osHas } from '@/features/economy/ui/progress/next/goesIn';
import { fitLines } from '@/features/economy/ui/shop/choice/fit';
import type { Snapshot } from '@/worker/game/types';
import { findDevices } from '../../sim/board';
import { cooledBy } from '../../sim/boardPower';
import { loopOpen } from '../../sim/heat/trial';
import type * as trialTypes from '../../sim/heat/trial';
import { caseFor, CASE_TIERS, getSpec } from '../../sim/specs';

function memoryOf({ board }: trialTypes.Build): number {
  let bytes = 0;
  for (const d of board.devices) {
    const spec = getSpec(d.spec);
    bytes += spec?.kind === 'ram' && d.burnt !== true ? spec.sizeBytes : 0;
  }
  return bytes;
}

/** Why the board does not go into the case that is there, or null. */
export function caseWhy(s: Snapshot, spec: string): string | null {
  const tier = /^board(?<tier>\d+)$/u.exec(spec)?.groups?.['tier'],
    need = tier === undefined ? 0 : caseFor(Number(tier));
  return s.sandbox || need <= s.caseTier ? null : `It needs a bigger case: the ${CASE_TIERS[need]?.name ?? 'next one'}`;
}

/** Why the machine with the part (`build`) does not work, or null. `s`: the machine with the place empty. */
export function brokenWhy(
  s: Snapshot,
  { slot, spec }: { slot: string; spec: string },
  build: trialTypes.Build,
): string | null {
  const kind = getSpec(spec)?.kind,
    no = kind === undefined ? undefined : fitLines(s, spec).find((x) => !x.ok && x.works !== true);
  if (no !== undefined) {
    return `${no.label}: ${no.text}`;
  }
  if (kind === 'cooler' && !findDevices(build.board, 'cpu').some((cpu) => cooledBy(build.board, cpu, { slot }))) {
    return 'Fit its processor first: it sits on it';
  }
  if (kind === 'cooler' && loopOpen(build.board)) {
    return 'It is a pump: fit a radiator first';
  }
  return kind === 'ram' && !osHas(s, memoryOf(build)) ? 'The OS needs more memory than that' : null;
}

/** What works of a part that works only in part. */
export const partlyWords = (s: Snapshot, spec: string): string[] =>
  fitLines(s, spec).flatMap((x) => (x.works === true && x.short !== undefined ? x.short : []));
