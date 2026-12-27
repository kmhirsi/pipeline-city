// Where a part that is let go goes in: its socket, the seat that belongs to it, or the first free place of the server under it.
import { afterAll, assert, beforeEach, expect, test } from 'vitest';
import { snapshot } from '@/app/store';
import { BOARD_TIERS } from '@/features/board/sim/caseBoardSpecs';
import { Game } from '@/worker/game/game';
import { liveRefusal } from './device';
import { target } from './targets';

type Part = Parameters<typeof target>[0];
const isPart = (x: unknown): x is Part => typeof x === 'object' && x !== null && 'free' in x;
/** A part of the shelf that fits these slots, with what the target reads of it. */
const part = (free: string[], why: string | null = null): Part => {
  const made: unknown = { free: new Set(free), swap: new Set(), why };
  assert(isPart(made));
  return made;
};

const s = new Game({ seed: 1, sandbox: true, preassembled: true }).snapshot();
beforeEach(() => {
  snapshot.value = s;
});
afterAll(() => {
  snapshot.value = null;
});

test('a heatsink let go on a processor goes over that one, and a processor on a heatsink under it', () => {
  expect(target(part(['heatsink-s0', 'heatsink-s1']), 'socket-s1')).toBe('heatsink-s1');
  expect(target(part(['socket-s0']), 'heatsink-s0')).toBe('socket-s0');
  expect(target(part(['heatsink-s0']), 'socket-s1')).toBeNull();
});

test('a part let go elsewhere on the server goes in the first free place', () => {
  expect(target(part(['dimm2', 'dimm3']), 'server.body')).toBe('dimm2');
  expect(target(part([]), 'server.lid')).toBeNull();
  expect(target(part(['dimm2'], 'no'), 'server.body')).toBeNull();
});

test('a server that runs lets go of its drives, fans and supplies; a PC of nothing', () => {
  const asks = ['ssd1', 'fan80s', 'psus1', 'ram3', 'cpus1', 'heats1'],
    free = (boardTier: number): string[] => asks.filter((spec) => liveRefusal({ spec }, { boardTier }) === null);
  expect(free(s.boardTier)).toStrictEqual([]);
  expect(free(BOARD_TIERS.findIndex((t) => t.server === true))).toStrictEqual(['ssd1', 'fan80s', 'psus1']);
});
