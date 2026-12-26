import { describe, expect, it } from 'vitest';
import { REP_CAUSES } from '../../features/economy/sim/repCause';
import { reputationChip } from './logic';
import { snap } from './testdata';

describe('the reputation read-out', () => {
  it('is plain while clients are content', () => {
    const c = reputationChip(snap({ reputation: 1.2 }));
    expect(c).toMatchObject({ value: '1.20', level: '', why: '' });
    // (just under 1 is the clients' normal wait: no alarm, even when the simulation has a reason)
    expect(reputationChip(snap({ reputation: 0.95, reputationReason: 'waiting' }))).toMatchObject({
      level: '',
      why: '',
    });
  });

  it('takes a colour and the reason of the simulation when it is low', () => {
    const c = reputationChip(snap({ reputation: 0.75, reputationReason: 'slow' }));
    expect(c).toMatchObject({ level: 'warn', why: 'too slow' });
    expect(c.title).toContain('fewer clients');
    expect(c.title).toContain('took too long');
    expect(reputationChip(snap({ reputation: 0.4, reputationReason: 'full' }))).toMatchObject({
      level: 'bad',
      why: 'queue full',
    });
  });

  it('never guesses: with no reason it only says that it is low', () => {
    expect(reputationChip(snap({ reputation: 0.5, reputationReason: null })).why).toBe('low');
  });

  it('has three words at most for every reason', () => {
    for (const reputationReason of [...REP_CAUSES, 'waiting'] as const) {
      const { why } = reputationChip(snap({ reputation: 0.5, reputationReason }));
      expect(why).toMatch(/^[a-z]+(?: [a-z]+){1,2}$/u);
    }
  });
});
