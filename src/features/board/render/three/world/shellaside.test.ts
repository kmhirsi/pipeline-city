// The layout while a new board or case is built beside the old one: the new tiers' in a slice, the shown machine's in the frames between.
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import { Group } from 'three';
import { snap } from '@/core/ui/testdata';
import { LAYOUT_CASE, LAYOUT_TIER, setLayoutTier } from '../../layout/layout';
import { ChipQueue } from '../chipqueue';
import { Aside } from './shellaside';
import type * as shellasideTypes from './shellaside';
import type * as worldTypes from './world';

type Core = worldTypes.Core;
type ShellBuild = shellasideTypes.ShellBuild;

const isCore = (x: unknown): x is Core => typeof x === 'object' && x !== null && 'held' in x;

const tiers = (): number[] => [LAYOUT_TIER, LAYOUT_CASE];

/** The room that shows, with the city in its window, and a build for a board of tier 1 in a case of tier 3. */
function world() {
  const window = new Group(),
    city = new Group(),
    c: unknown = { held: { room: { window, outside: { mesh: city } } } },
    b: ShellBuild = {
      key: '1|3|high',
      mk: '',
      whole: true,
      newRoom: true,
      chips: new ChipQueue(),
      room: null,
      machine: null,
      programs: [],
      state: 'builds',
    };
  window.add(city);
  assert(isCore(c));
  return { window, city, b, aside: new Aside(c, b, snap({ boardTier: 1, caseTier: 3 })) };
}

describe('a build aside', () => {
  beforeEach(() => {
    setLayoutTier(2, 2);
  });
  afterEach(() => {
    setLayoutTier(0, 0);
  });

  it('gives the frames between its slices the layout and the city of the room that shows', async () => {
    const { window, city, aside } = world();
    aside.enter();
    expect(tiers()).toStrictEqual([1, 3]);
    new Group().add(city); // (the new room's window takes the city)
    const turn = aside.turn();
    expect([tiers(), city.parent]).toStrictEqual([[2, 2], window]);
    await turn;
    expect(tiers()).toStrictEqual([1, 3]);
  });

  it('leaves the shown layout all through the shading, which waits for its workers', async () => {
    const { aside } = world();
    aside.enter();
    await aside.roomTurn('Shading the corners');
    await aside.roomTurn();
    expect(tiers()).toStrictEqual([2, 2]);
    await aside.roomTurn('Tidying the room');
    expect(tiers()).toStrictEqual([1, 3]);
  });

  it('gives the machine’s slices the new tiers while the room shades', async () => {
    const { aside } = world(),
      { slice: machineTurn } = aside.slices;
    await aside.roomTurn('Shading the corners');
    await machineTurn();
    expect(tiers()).toStrictEqual([1, 3]);
    const room = aside.roomTurn();
    expect(tiers()).toStrictEqual([2, 2]);
    await room;
    expect(tiers()).toStrictEqual([2, 2]);
  });

  it('leaves the layout alone once it is dropped, and ends the room’s build', async () => {
    const { b, aside } = world();
    aside.enter();
    const turn = aside.roomTurn();
    b.state = 'dropped';
    setLayoutTier(0, 1); // (another room stands)
    await expect(turn).rejects.toThrow('the swap is off');
    aside.back();
    expect(tiers()).toStrictEqual([0, 1]);
  });
});
