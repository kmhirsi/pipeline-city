// The scenes of `bench-play`: the views and menus of the game, driven with keys and the real pointer.

/** @typedef {import('playwright-core').Page} Page */
/** @typedef {[string, () => Promise<unknown>, (ms: number) => Promise<unknown>]} Scene its name, what comes before (not measured), what is measured */

/** The hand on the keys and the pointer. @param {Page} page @param {{ W: number, H: number }} size */
const handOf = (page, { W, H }) => {
  const wait = async (/** @type {number} */ ms) => page.waitForTimeout(ms);
  const key = async (/** @type {string} */ k) => page.keyboard.press(k);
  const press = async (/** @type {string} */ k, ms = 3500) => {
    await page.mouse.move(W / 2, 4);
    await key(k);
    await wait(ms);
  };
  const orbit = async (/** @type {number} */ ms) => {
    const x = W * 0.55,
      y = H / 2,
      r = W / 12,
      t0 = Date.now();
    await page.mouse.move(x + r, y);
    await page.mouse.down({ button: 'right' });
    for (let t = 0; t < ms; t = Date.now() - t0) {
      const a = (t / ms) * Math.PI * 4;
      await page.mouse.move(x + r * Math.cos(a), y + r * Math.sin(a));
      await wait(8);
    }
    await page.mouse.up({ button: 'right' });
  };
  const escape = async () => {
    await key('Escape');
    await wait(600);
  };
  return { wait, key, press, orbit, escape };
};

/** @param {ReturnType<typeof handOf>} hand @returns {Scene[]} */
const views = ({ wait, key, press, orbit }) => [
  ['room', async () => press('r'), wait],
  ['room orbit', async () => press('r'), orbit],
  ['board', async () => press('b'), wait],
  ['board orbit', async () => press('b'), orbit],
  ['cpu', async () => press('f', 5000), wait],
  [
    'flights',
    async () => press('r'),
    async (ms) => {
      for (const k of ['b', 'f', 'b', 'r']) {
        await key(k);
        await wait(ms / 4);
      }
    },
  ],
];

/** @param {ReturnType<typeof handOf>} hand @returns {Scene[]} */
const menus = ({ wait, key, press, escape }) => [
  [
    'air opens',
    async () => press('b'),
    async (ms) => {
      await key('a');
      await wait(ms);
    },
  ],
  [
    'air stays',
    async () => wait(500),
    async (ms) => {
      await wait(ms);
      await key('a');
    },
  ],
  [
    'shop opens',
    async () => press('r'),
    async () => {
      await key('2');
      await wait(2500);
    },
  ],
  [
    'shop stays',
    async () => wait(500),
    async (ms) => {
      await wait(ms);
      await escape();
    },
  ],
  [
    'shop again',
    async () => wait(1000),
    async () => {
      await key('2');
      await wait(2500);
      await escape();
    },
  ],
];

/** Every scene, in the order they are played. @param {Page} page @param {{ W: number, H: number }} size */
export const scenesOf = (page, size) => {
  const hand = handOf(page, size);
  return [...views(hand), ...menus(hand)];
};
