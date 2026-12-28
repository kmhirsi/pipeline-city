// The marks that the player has earned with the build challenges (`sandbox/sim/challenges.ts`): kept in the browser like the saved builds, a per-viewer convenience.
import { signal } from '@preact/signals';
import { CHALLENGES } from '@/features/sandbox/sim/challenges';
import type * as challenges from '@/features/sandbox/sim/challenges';

const KEY = 'pipeline-city.marks';

type Marks = ReadonlySet<challenges.ChallengeId>;

function stored(): Marks {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(CHALLENGES.map((c) => c.id).filter((id) => Array.isArray(raw) && raw.includes(id)));
  } catch {
    return new Set();
  }
}

export const buildMarks = signal<Marks>(stored());

/** The marks that this machine earns and the player does not have yet: they are the player's from now on. True: there was one. */
export function earnMarks(m: challenges.Scored): boolean {
  const had = buildMarks.peek(),
    got = CHALLENGES.filter((c) => !had.has(c.id) && c.met(m)).map((c) => c.id);
  if (got.length === 0) {
    return false;
  }
  buildMarks.value = new Set([...had, ...got]);
  try {
    localStorage.setItem(KEY, JSON.stringify([...buildMarks.peek()]));
  } catch {
    /* storage blocked: the marks last as long as the page */
  }
  return true;
}
