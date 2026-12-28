// What the tag over a PC shows, for one machine. The tag takes this and an anchor only, so a second machine needs no new tag.
import { fitting } from '@/app/interaction';
import { plainStatus } from '@/core/ui/logic';
import { programRate, rateText } from '@/features/jobs/ui/programRate';
import type { Snapshot } from '@/worker/game/game';
import type { Alert } from '../../sim/alerts/types';

export interface PcStatus {
  id: number;
  name: string;
  /** The state in plain words, and the sentence behind it (its tooltip). */
  word: string;
  title: string;
  tone: 'busy' | 'ok' | 'warn' | 'bad' | 'idle';
  /** How far the state has come (0 to 1); null: it works, and nobody knows for how long. */
  ring: number | null;
  /** The machine can start with a press: the tag shows the Boot button. */
  boot: boolean;
  powered: boolean;
  /** Programs that finished in the last minute of game time. */
  rate: string;
  warnings: readonly Alert[];
}

/** A new board or case is made ready and moves in: nobody knows for how long, and the PC does not start meanwhile. */
const FITTING = {
  word: 'Fitting…',
  title: 'The new board or case is made ready, then it goes in with the parts.',
  tone: 'busy',
  ring: null,
} as const;

/** `s` is of the machine with this id. `warnings`: what is wrong with it (`sim/alerts/alerts.ts`). */
export function pcStatus(
  s: Snapshot,
  { id, name }: { id: number; name: string },
  warnings: readonly Alert[],
): PcStatus {
  const { word, title, tone, ring } = fitting.value ? FITTING : plainStatus(s);
  return {
    id,
    name,
    word,
    title,
    tone,
    ring,
    boot: tone === 'idle',
    powered: s.powered,
    rate: rateText(programRate(s, id)),
    warnings,
  };
}
