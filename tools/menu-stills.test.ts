// The stills of the page's first frame (`npm run menustills`, index.html `#boot`). `npm run build` runs this: the room's light bake or the menu's camera that
// changed makes them stale, and the live room would come up over a picture of the old one.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { SHAPES, sourceHash, STILLS } from './menu-stills-source.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)),
  dir = path.join(root, 'public/menu');

test('there is a still of each room, for each shape of the window, dark and lit', () => {
  const there = readdirSync(dir).filter((f) => f.endsWith('.webp'));
  expect(there.toSorted().join(' ')).toBe(STILLS.toSorted().join(' '));
});

test('the stills are of the room as it is lit now, seen from the menu: run npm run menustills', () => {
  expect(readFileSync(path.join(dir, 'manifest.json'), 'utf8')).toContain(`"source": "${sourceHash(root)}"`);
});

test('the page gives each still the proportions it was taken at', () => {
  const page = readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const { w, h } of Object.values(SHAPES)) {
    expect(page).toContain(`aspect-ratio: ${w / h};`);
  }
});
