// The one document-level UI sound listener. It reads `data-cue` (uiCues.ts) for click, Enter and Space on non-native cue elements, checkbox change and arrow keys,
// and plays Esc as Back while a dialog or menu is open. Installed once from initAudio. playCue is silent before the unlock gesture.
import { playCue } from './engine';
import * as uiCues from './uiCues';

const CUE_SELECTOR = `[${uiCues.CUE_ATTR}]`;
/** Esc plays Back while one of these is open (checked in the capture phase, before the handler closes it). */
const OPEN_SELECTOR = '[role="dialog"], [role="alertdialog"], [role="menu"]';

const cueOf = (t: EventTarget | null): HTMLElement | null =>
  t instanceof Element ? t.closest<HTMLElement>(CUE_SELECTOR) : null;

/** A key target that can carry a tag or a role. Tests run without the DOM classes, so no `instanceof Element`. */
const isElementLike = (t: EventTarget | null): t is Element => t !== null && ('tagName' in t || 'getAttribute' in t);

/** The tag name of a key target. Without one, a role other than "button" means an element that makes no click of its own. */
function tagOf(t: Element | null): string {
  const tag = t?.tagName ?? '';
  if (tag !== '') {
    return tag;
  }
  const role = t?.getAttribute?.('role') ?? '';
  return role !== '' && role !== 'button' ? 'DIV' : 'BUTTON';
}

/** The part of the window the listener uses: the capture-phase keydown. */
type CueWindow = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/** Plays the cue an element has for one kind of event, if any. */
function playFor(ev: uiCues.UiEvent, el: HTMLElement | null, on = false): void {
  const id = el && uiCues.uiCueFor(ev, el.getAttribute(uiCues.CUE_ATTR), on);
  if (id) {
    playCue(id);
  }
}

function playClick(el: HTMLElement): void {
  playFor('click', el);
}

/** The cue of a key: Esc is Back while a dialog or menu is open, Enter or Space click a cue element, ← → change a value. */
function keyCue(doc: Document, e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (doc.querySelector(OPEN_SELECTOR)) {
      playCue('ui_back');
    }
    return;
  }
  if (!e.repeat && uiCues.keyNeedsCue(e.key, tagOf(isElementLike(e.target) ? e.target : null))) {
    // Enter or Space on a focused cue element that makes no click of its own (a role="radio" div): play its click cue here.
    const el = cueOf(e.target);
    if (el && e.target === el) {
      playClick(el);
    }
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    playFor('value', cueOf(e.target));
  }
}

function onClick(e: Event): void {
  const el = cueOf(e.target);
  if (el) {
    playClick(el);
  }
}

function onChange(e: Event): void {
  const t = e.target;
  if (t instanceof HTMLInputElement) {
    playFor('toggle', cueOf(t), t.checked);
  }
}

/** Installs the listeners on `doc`. Returns a function that removes them (tests). */
export function installUiCues(doc: Document = document, win: CueWindow = globalThis): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    keyCue(doc, e);
  };

  win.addEventListener('keydown', onKeyDown, true);
  doc.addEventListener('click', onClick);
  doc.addEventListener('change', onChange);
  return () => {
    win.removeEventListener('keydown', onKeyDown, true);
    doc.removeEventListener('click', onClick);
    doc.removeEventListener('change', onChange);
  };
}
