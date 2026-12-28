// The small switch follows its shelf, and the save keeps it (smallSwitch.ts).

import { describe, expect, it } from 'vitest';
import { must } from '../../../core/sim/must';
import { Game } from '../game';
import type { Save } from '../save';
import { netRig } from '../testkit';
import { placePc } from './placeGame';
import type { PlaceId } from './places';
import { checkSmall, hangSmall } from './smallSwitch';

/** Through JSON, as the app stores it. */
const file = (g: Game): Save => {
  const text = JSON.stringify(g.toSave());
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/prefer-structured-clone -- the text is a save that was just written
  return JSON.parse(text) as Save;
};

function room(...places: PlaceId[]): Game {
  const first = netRig('ssd1');
  for (const place of places) {
    const id = first.biz.nextMachineId;
    Game.join(first.biz, { id, kind: 'pc', name: `PC ${id}`, place });
  }
  first.biz.site.small.spare = 1;
  hangSmall(first.biz);
  return first;
}
const smallOf = ({ biz }: Game): unknown => ({ at: [...biz.site.small.at], spare: biz.site.small.spare });

describe('the small switch and its shelf', () => {
  it('goes with the last PC of its shelf, waits, and hangs on the next shelf', () => {
    const g = room('w-low'),
      pc = must(g.biz.machines[1], 'PC 2');
    expect(smallOf(g)).toStrictEqual({ at: ['w'], spare: 0 });
    placePc(pc, 'bench');
    expect(smallOf(g)).toStrictEqual({ at: [], spare: 1 });
    placePc(pc, 'a-mid');
    expect(smallOf(g)).toStrictEqual({ at: ['a'], spare: 0 });
  });

  it('is in the save only when there is one', () => {
    const save = file(room('w-low')),
      back = Game.fromSave(save);
    expect(save.site?.small).toStrictEqual({ at: ['w'] });
    expect(smallOf(back)).toStrictEqual({ at: ['w'], spare: 0 });
    expect(file(netRig('ssd1')).site?.small).toBeUndefined();
  });

  it('the check of a save refuses what no game writes', () => {
    expect(() => {
      checkSmall({ at: [] });
      checkSmall({ at: ['w', 'a'], spare: 2 });
    }).not.toThrow();
    for (const bad of [null, {}, { at: ['x'] }, { at: ['w', 'w'] }, { at: [], spare: -1 }]) {
      expect(() => {
        checkSmall(bad);
      }).toThrow('site.small');
    }
  });
});
