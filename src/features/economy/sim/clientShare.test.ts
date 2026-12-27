// How many clients a machine brings (clientShare.ts).

import { beforeAll, describe, expect, it } from 'vitest';
import { bareServer, fit, SERVER_PARTS } from '@/worker/game/server.testkit';
import { netRig } from '@/worker/game/testkit';
import { clientShare } from './clientShare';
import { ECONOMY } from './economy';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

/** A server with these processors and OS. */
function shareOf(cpus: string[], os = 'os3'): number {
  const g = bareServer(),
    rest = SERVER_PARTS.filter((id) => !['cpus1', 'heats1', 'os3'].includes(id));
  for (const id of [...cpus.flatMap((cpu) => [cpu, 'heats1']), ...rest, os]) {
    fit(g, id);
  }
  return clientShare(g);
}

describe('the clients that a machine brings, in PCs', () => {
  it('a PC is one', () => {
    expect(clientShare(netRig('ssd1'))).toBe(1);
  });

  it('a server is one for each two cores, and four at the most', () => {
    expect(
      [['cpus1'], ['cpus2'], ['cpus3'], ['cpus1', 'cpus1'], ['cpus3', 'cpus3']].map((c) => shareOf(c)),
    ).toStrictEqual([2, 3, 4, 4, 4]);
  });

  it('a server is one while its OS leaves cores asleep, or with no OS', () => {
    expect(shareOf(['cpus3'], 'os2')).toBe(1);
    expect(clientShare(bareServer())).toBe(1);
  });
});
