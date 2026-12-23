// The Settings rows that hold a switch of the HUD's past. The "Zoom slow motion" switch left the HUD rail: it is a row in Settings, Interface.
import { assert, beforeEach, describe, expect, it } from 'vitest';
import { graphics } from '@/app/graphics';
import { zoomSlowOn } from '@/app/zoomSlow';
import { rowsOf } from './settingsRows';

const row = () => {
  const found = rowsOf('interface', graphics.value).find((r) => r.key === 'zoomslow');
  assert.exists(found, 'the row zoomslow is in Interface');
  assert(found.kind === 'pick', 'the row is a pick row');
  return found;
};

describe('the Interface row "Zoom slow motion"', () => {
  beforeEach(() => {
    zoomSlowOn.value = true;
  });

  it('offers On and Off and shows the live state', () => {
    expect(row().label).toBe('Zoom slow motion');
    expect(
      row()
        .options.map(([id]) => id)
        .toSorted(),
    ).toStrictEqual(['off', 'on']);
    expect(row().value).toBe('on');
  });

  it('picking Off turns zoomSlowOn off, and On turns it back on', () => {
    row().set('off');
    expect(zoomSlowOn.value).toBe(false);
    expect(row().value).toBe('off');
    row().set('on');
    expect(zoomSlowOn.value).toBe(true);
  });

  it('picking the state that is already set changes nothing', () => {
    row().set('on');
    expect(zoomSlowOn.value).toBe(true);
  });
});
