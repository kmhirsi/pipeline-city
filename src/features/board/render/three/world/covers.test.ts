import { afterEach, describe, expect, it } from 'vitest';
import { buildOpen, galleryOpen, shopOpen } from '@/core/ui/state';
import { roomRests } from './covers';

afterEach(() => {
  for (const flag of [buildOpen, galleryOpen, shopOpen]) {
    flag.value = false;
  }
});

describe('the room behind a window', () => {
  it('rests while the shop is open, and lives again once it is closed', () => {
    expect(roomRests()).toBe(false);
    shopOpen.value = true;
    expect(roomRests()).toBe(true);
    shopOpen.value = false;
    expect(roomRests()).toBe(false);
  });

  it('rests behind the stages of the main menu', () => {
    galleryOpen.value = true;
    expect(roomRests()).toBe(true);
    galleryOpen.value = false;
    buildOpen.value = true;
    expect(roomRests()).toBe(true);
  });
});
