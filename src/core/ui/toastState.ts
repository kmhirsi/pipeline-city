// Hint toasts. Which hints were shown is kept per viewer. `state.ts` re-exports it.

import { effect, signal } from '@preact/signals';
import { machinesView, nameInView, several } from '../../app/machinesView';
import { snapshot } from '../../app/store';
import { controlsOpen, gameMenuOpen, laptopOpen, settingsOpen } from './panelState';
import { newGameOpen } from './panels/newGameState';
import * as logic from './logic';
import { isAdvice } from './logicHints';
import { newTroubles, troubleKeys } from './logicMachine';
import { tutorialStepActive } from './tutorialState';
import { readStore, writeStore } from './viewerStore';

const HINTS_KEY = 'pipeline-city.hints';

function loadSeen(): Set<string> {
  try {
    const v: unknown = JSON.parse(readStore(HINTS_KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
const seen = loadSeen();
/** At most MAX_TOASTS are visible; the rest wait in `queued` and appear as the visible ones go away. */
export const toasts = signal<logic.Hint[]>([]);
const queued = signal<logic.Hint[]>([]);
const TOAST_MS = 8000;

/** What the button of a hint does, by the hint's id: a feature sets it (`features/board/ui/alerts/hintWay.ts`). Null: the hint has no button. */
export const hintRoute = signal<(id: string) => (() => void) | null>(() => null);

/** A screen covers the place of the toasts: they wait, and none ends unseen. */
export const toastsWait = (): boolean =>
  gameMenuOpen.value || settingsOpen.value || controlsOpen.value || newGameOpen.value || laptopOpen.value;

/** Ends a toast once it was on screen long enough. */
function endLater(id: string): void {
  setTimeout(() => {
    if (toastsWait()) {
      endLater(id);
    } else {
      dismissToast(id);
    }
  }, TOAST_MS);
}

function pump(visible: logic.Hint[], queue: logic.Hint[]): void {
  const r = logic.fillToasts(visible, queue);
  for (const t of r.visible) {
    if (!visible.includes(t)) {
      endLater(t.id);
    }
  }
  toasts.value = r.visible;
  queued.value = r.queue;
}

export function dismissToast(id: string): void {
  pump(
    toasts.value.filter((t) => t.id !== id),
    queued.value,
  );
}

function showHint(h: logic.Hint): void {
  seen.add(h.id);
  writeStore(HINTS_KEY, JSON.stringify([...seen]));
  pump(toasts.value, [...queued.value, h]);
}

/** The "Next" line has a thing to do (`nextNow.ts`): the hints that tell what to do are silent, also the one on the screen. */
export const nextSpeaks = signal(false);
effect(() => {
  if (nextSpeaks.value) {
    pump(
      toasts.peek().filter((t) => !isAdvice(t.id)),
      queued.peek().filter((t) => !isAdvice(t.id)),
    );
  }
});

/** Forget which hints were shown (the menu's "Show hints again"). */
export function resetHints(): void {
  seen.clear();
  writeStore(HINTS_KEY, '[]');
}

/** A trouble that comes and goes speaks once in this many ticks (ten minutes of game time). */
const AGAIN_TICKS = 600;
let troubles: ReadonlySet<string> | null = null;
const told = new Map<string, number>();

/** Says a trouble before the hints that wait, as it costs money now. The same one waits `AGAIN_TICKS` before it speaks again. */
export function tellTrouble(hint: logic.Hint): void {
  const tick = snapshot.peek()?.baseTick ?? 0;
  if (tick - (told.get(hint.id) ?? -AGAIN_TICKS) >= AGAIN_TICKS) {
    told.set(hint.id, tick);
    pump(toasts.peek(), [hint, ...queued.peek()]);
  }
}

/** The machine out of view that stops, burns or loses its network says so, with its name; the store sets both signals in one batch. */
effect(() => {
  const { machines, inView } = machinesView.value;
  if (machines.length === 0) {
    troubles = null; // (the next game's first account is old news)
    told.clear();
    return;
  }
  const fresh = troubles === null ? [] : newTroubles(troubles, machines, inView);
  troubles = troubleKeys(machines);
  for (const { machine, name, warning } of fresh) {
    tellTrouble({ id: `machine:${machine}:${warning.kind}`, text: `${name}: ${warning.text}`, machine, risk: true });
  }
});

effect(() => {
  const s = snapshot.value;
  if (!s) {
    return;
  }
  // Hints wait while a tutorial step is active: the card is the one thing to read then.
  if (tutorialStepActive(s)) {
    return;
  }
  const isQuiet = nextSpeaks.value;
  for (const h of logic.newHints(s, seen).filter((x) => !isQuiet || !isAdvice(x.id))) {
    // (it stays up when the view goes to another machine, so it says which one it speaks of)
    showHint(several.peek() ? { ...h, text: `${nameInView.peek()}: ${h.text}` } : h);
  }
});
