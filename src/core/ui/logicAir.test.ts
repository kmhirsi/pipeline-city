// The tooltip of the air conditioner.
import { expect, test } from 'vitest';
import type { SnapSite } from '../../worker/game/typesSite';
import { describeAir } from './logicAir';
import { roomAccount } from './testdata.fleet';

type Air = NonNullable<SnapSite['climate']['airCon']>;
const AIR: Air = {
  model: 'aircon1',
  name: 'Split unit',
  on: true,
  live: true,
  targetC: 25,
  circuit: 'room',
  coolingW: 1750,
  drawW: 473,
  maxW: 3500,
  gain: 3.7,
};
const site = (airCon: Air | null): SnapSite => {
  const room = roomAccount();
  return { ...room, climate: { ...room.climate, airCon } };
};

test.each([
  [{}, 'Holds 25 °C: 1,750 W of heat out for 470 W'],
  [{ live: false }, 'Its circuit has no power: click it, then again to set it'],
  [{ on: false }, 'It is off: click it, then again to set it'],
  [{ coolingW: 0 }, 'The room is not over 25 °C, so it waits'],
])('says what it does with %o', (over, plain) => {
  expect(describeAir('aircon', site({ ...AIR, ...over }))).toStrictEqual({ title: 'Split unit', plain });
});

test('has nothing to say of what the game does not have', () => {
  expect(describeAir('aircon', site(null))).toBeNull();
  expect(describeAir('rack', site(AIR))).toBeNull();
});
