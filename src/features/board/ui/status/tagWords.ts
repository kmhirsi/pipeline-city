// What a tag says when it stands for one machine or for several, and which of them a click leads to.
import { targetOf } from '@/core/ui/logicFleet';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';

type Machines = readonly MachineSummary[];

export const nameAndState = (m: MachineSummary): string => `${m.name}: ${machineWord(m).word}`;

export const nameOf = (ms: Machines): string => (ms.length === 1 ? (ms[0]?.name ?? '') : `${ms.length} PCs`);

/** The worst state first. */
const TONES = ['bad', 'warn', 'busy', 'ok', 'idle'] as const;

/** The machines' states in few words: the one they share, or how many have the worst one. */
export function stateOf(ms: Machines): Pick<ReturnType<typeof machineWord>, 'word' | 'tone'> {
  const [first, ...rest] = ms
      .map((m) => machineWord(m))
      .toSorted((a, b) => TONES.indexOf(a.tone) - TONES.indexOf(b.tone)),
    { word = '', tone = 'idle' } = first ?? {},
    same = 1 + rest.filter((x) => x.word === word).length;
  return { word: same === ms.length ? word : `${same} ${word.toLowerCase()}`, tone };
}

/** The one of them that needs the player most, and why. Null: there is none of them. */
export function worstOf(ms: Machines): { id: number; why: string | null } | null {
  const trouble = targetOf(ms, -1),
    warned = ms.find((m) => m.warnings.length > 0) ?? ms[0];
  if (trouble?.kind === 'trouble') {
    return { id: trouble.id, why: `${trouble.name}: ${trouble.why}` };
  }
  const [warning] = warned?.warnings ?? [];
  return warned ? { id: warned.id, why: warning ? `${warned.name}: ${warning.text}` : null } : null;
}
