// The loading picture (index.html `#boot`, docs/render/load.md "The loading picture"): it covers the page from the first paint until the room and all that stands
// in it can be seen and the page is calm. Then it fades out over the live picture, and the menu shows. The 3D world's mount says its stages and how far along it is.
import { signal } from '@preact/signals';

/** The boot screen has gone, or is going: the menu shows. */
export const booted = signal(false);

let share = 0;

/** Behind the loading picture, which needs none of the page's time, a slice of a work may take this long (ms). */
const LOAD_MS = 40;
/** What a slice of a work may take now, of `ms` while the player sees the room. */
export const workMs = (ms: number): number => (booted.peek() ? ms : Math.max(ms, LOAD_MS));

/** The boot screen, or null (no page, or the screen has gone). */
const bootScreen = (): HTMLElement | null =>
  // oxlint-disable-next-line unicorn/prefer-query-selector -- an id lookup is what this means, and the tests' page stubs only `getElementById`
  typeof document === 'undefined' ? null : document.getElementById('boot');

/** The stage the boot is at (said under the name) and how far along it is, 0 to 1: the line only grows. */
export function bootStage(label: string, at: number): void {
  share = Math.max(share, Math.min(1, at));
  const el = bootScreen();
  if (!el) {
    return;
  }
  el.style.setProperty('--boot', share.toFixed(3));
  const t = el.querySelector('.boot-stage');
  if (t && t.textContent !== label) {
    t.textContent = label;
  }
}

/**
 * The 3D world could not start (no WebGL, or the renderer threw): the boot screen stays and says so, with a way to try again. Before this the screen
 * went on its way and the game started on a black view with a HUD and no board.
 */
export function bootFail(error: unknown): void {
  const el = bootScreen();
  if (!el) {
    return;
  }
  const text = error instanceof Error ? error.message : String(error);
  const webgl = /webgl/iu.test(text);
  el.classList.add('fail');
  const stage = el.querySelector('.boot-stage'),
    help = el.querySelector('.boot-help');
  if (stage) {
    stage.textContent = webgl ? 'WebGL is not available' : 'The 3D world could not start';
  }
  if (help) {
    help.textContent = webgl
      ? 'Pipeline City draws its world with WebGL 2. Your browser has it switched off, or does not support it. Turn on hardware acceleration in the browser settings, or try another browser.'
      : 'Reload the page to try again. If it fails again, try another browser.';
  }
}

/** The eye's way from where the picture is to the menu's own place, as the live room shows (ms). */
const HOME = { duration: 1500, easing: 'cubic-bezier(0.4, 0, 0.1, 1)', fill: 'forwards' } as const;

/** The picture and the live room under it go to the menu's place as one, so nothing is seen to jump while one fades over the other. */
function goHome(el: HTMLElement): void {
  const room = el.querySelector('.boot-room'),
    board = document.querySelector('#board');
  if (!room || !board) {
    return;
  }
  const at = `scale(${new DOMMatrixReadOnly(getComputedStyle(room).transform).a})`,
    mid = 'translate(-50%, -50%)';
  room.animate([{ transform: `${mid} ${at}` }, { transform: `${mid} scale(1)` }], HOME);
  board.animate([{ transform: at }, { transform: 'scale(1)' }], { ...HOME, fill: 'none' });
}

/** The room can be seen, and the page is calm: the boot screen fades out and goes. */
export function bootDone(): void {
  if (booted.peek()) {
    return;
  }
  booted.value = true;
  const el = bootScreen();
  if (!el) {
    return;
  }
  bootStage('Ready', 1);
  el.classList.add('done');
  // Reduced motion: no fade, so no transition ends; the screen goes at once.
  let calm = false;
  try {
    calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    calm = false;
  }
  if (calm) {
    el.remove();
    return;
  }
  goHome(el);
  // (the line's own transition ends inside it)
  el.addEventListener('transitionend', (e) => {
    if (e.target === el && e.propertyName === 'opacity') {
      el.remove();
    }
  });
  setTimeout(() => {
    el.remove();
  }, 2000);
}

/** After the page's next paint: what was just set (a stage of the boot screen, "Saving…") shows before the work that holds the page. */
export const nextPaint = async (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });
