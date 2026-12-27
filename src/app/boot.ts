// The boot screen (index.html `#boot`, docs/render/load.md): it covers the page from the first paint until the board can be seen, then fades
// out over the live picture, and the title and the menu show. The 3D board's mount says its stages and how far along it is; the 2D board is
// ready at once.
import { signal } from '@preact/signals';

/** The boot screen has gone, or is going: the title and the menu may show. */
export const booted = signal(false);

let share = 0;

/** The boot's stage label and how far along it is (0 to 1), for the loading screen (menu 03, `MainMenu`). */
export const bootProgress = signal({ label: 'Loading', share: 0 });

/** The boot screen, or null (no page, or the screen has gone). */
const bootScreen = (): HTMLElement | null =>
  // oxlint-disable-next-line unicorn/prefer-query-selector -- an id lookup is what this means, and the tests' page stubs only `getElementById`
  typeof document === 'undefined' ? null : document.getElementById('boot');

/** The stage the boot is at (said under the bar) and how far along it is, 0 to 1: the bar only grows. */
export function bootStage(label: string, at: number): void {
  share = Math.max(share, Math.min(1, at));
  bootProgress.value = { label, share };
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

// The still of the player's own room, and what it is a picture of: the page's first script reads both (index.html).
const STILL_KEY = 'pc.bootStill',
  STILL_OF_KEY = 'pc.bootStill.of';

/** What a still taken now is a picture of: the build (its light, its models), the case on the desk, and the window's shape. */
export const stillOf = (caseTier: number): string =>
  `${import.meta.env['VITE_BUILD']}|${caseTier}|${(innerWidth / innerHeight).toFixed(2)}`;

/** What the worker answers: the still as a WebP, or none. */
export type StillAnswer = Blob | null;

/** The worker that makes the stills (`still.worker.ts`), once one is asked for. */
let stills: Worker | null = null;
/** What the still in the works is a picture of. */
let taken = '';

function stillWorker(): Worker {
  if (!stills) {
    stills = new Worker(new URL('still.worker.ts', import.meta.url), { type: 'module' });
    stills.addEventListener('message', (e: MessageEvent<StillAnswer>) => {
      keep(e.data, taken);
    });
  }
  return stills;
}

/**
 * Keeps a still of the canvas, the menu's picture, for the first frame of the next visit; `of`: what it is a picture of (`stillOf`). Call right after a draw, in the same task: the buffer is not kept. Only the
 * snapshot is taken here (a copy on the graphics card); a worker reads it back and encodes it, so no frame waits for the card's answer.
 */
export async function saveStill(src: HTMLCanvasElement, of: string): Promise<void> {
  try {
    if (!src.width || !src.height) {
      return;
    }
    const shot = await createImageBitmap(src);
    taken = of;
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Worker.postMessage` has no target origin; the rule means `window.postMessage`
    stillWorker().postMessage(shot, [shot]);
  } catch {
    /* no snapshot or no worker here: the next boot has the still it had */
  }
}

/** The still's bytes, stored as the picture address the boot screen reads. */
function keep(blob: StillAnswer, of: string): void {
  if (blob?.type !== 'image/webp') {
    return;
  }
  const r = new FileReader();
  r.addEventListener('load', () => {
    try {
      if (typeof r.result === 'string') {
        localStorage.removeItem(STILL_OF_KEY); // (no old name on a new picture, if the storage is full)
        localStorage.setItem(STILL_KEY, r.result);
        localStorage.setItem(STILL_OF_KEY, of);
      }
    } catch {
      /* no storage: the next boot has no still */
    }
  });
  r.readAsDataURL(blob);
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
  // (the screen covers the menu again: a game started now could never show)
  el.classList.remove('menu');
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

/**
 * The menu stands over the boot screen while the world loads (`#boot.menu`, index.html): the title and the buttons are the page's own, so the
 * screen keeps its picture and a thin line of progress at its foot. A game chosen now starts when the screen goes (`startSim`).
 */
export function bootMenu(): void {
  bootScreen()?.classList.add('menu');
}

/** The board can be seen: the boot screen fades out and goes. */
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
  // (the bar's own transition ends inside it)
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
