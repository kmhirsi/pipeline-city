// The page side of `tools/menu-stills.mjs`. Playwright sends each function's source alone, so each one holds all it needs.

/**
 * A game with a sound machine in the case of this tier, as the save of a player who has run it.
 * @param {number} caseTier
 */
export async function saveOf(caseTier) {
  const [{ presetGame }, { BUILD_PRESETS }] = await Promise.all([
    import('/src/features/board/sim/buildpreset.ts'),
    import('/src/features/board/sim/buildspecs.ts'),
  ]);
  // (Budget, Gaming and Workstation stand in the cases 1 to 3. The first case takes the lowest parts)
  const preset = BUILD_PRESETS[Math.max(0, caseTier - 1)];
  if (preset === undefined) {
    throw new Error(`no machine for case ${caseTier}`);
  }
  const game = await presetGame(caseTier === 0 ? { ...preset, level: 0.1 } : preset);
  if (game.board.caseTier !== caseTier) {
    throw new Error(`the machine stands in case ${game.board.caseTier}, not in case ${caseTier}`);
  }
  const save = game.toSave();
  return JSON.stringify({ ...save, progress: { ...save.progress, poweredOn: true } });
}

/**
 * Runs before the page's own scripts: the save, and the layer the page is to show (`app/menu/stillTool.ts`).
 * @param {{ save: string | null, dark: boolean }} what
 */
export function prepare({ save, dark }) {
  localStorage.clear();
  if (save !== null) {
    localStorage.setItem('pipeline-city.autosave', save);
    localStorage.setItem('pipeline-city.autosave.at', String(Date.now()));
  }
  globalThis.__menuStill = { dark };
}

/** The room alone: no menu and no loading screen over it. */
export function roomAlone() {
  const style = document.createElement('style');
  style.textContent = '#hud, #boot { display: none !important; }';
  document.head.append(style);
}

/**
 * A screenshot (PNG, base64) as a WebP, base64 again.
 * @param {{ png: string, quality: number }} shot
 */
export async function webpOf({ png, quality }) {
  const response = await fetch(`data:image/png;base64,${png}`),
    bitmap = await createImageBitmap(await response.blob()),
    canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  const url = canvas.toDataURL('image/webp', quality);
  return url.slice(url.indexOf(',') + 1);
}
