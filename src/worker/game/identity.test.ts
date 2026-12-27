// The short half of the identity check (`identity.long.test.ts` holds the long half, and says how to update both): one PC, the same saves and snapshots.
import { describe, expect, it } from 'vitest';
import { hostRun, keysRun } from './identity.testkit';

describe('one machine, the first minutes', () => {
  it('a new player through the worker messages', () => {
    expect(hostRun(5)).toMatchSnapshot();
  });
  it('a campaign on USB keys', () => {
    expect(keysRun(11, 400)).toMatchSnapshot();
  });
});
