// The story as the last card tells it: read once, when the card comes. A snapshot that a command brings does not change it.

import { machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { storyNow } from './story';
import { builtWords, factsOf } from './storyWords';
import type * as words from './storyWords';

export function tell(): { built: string; facts: words.Fact[] } {
  const s = snapshot.peek(),
    { machines } = machinesView.peek();
  return s
    ? { built: builtWords(machines, s.site.power.full?.goalW ?? 0), facts: factsOf(s, machines, storyNow()) }
    : { built: '', facts: [] };
}
