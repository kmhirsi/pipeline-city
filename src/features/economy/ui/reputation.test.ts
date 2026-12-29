import { describe, expect, it } from 'vitest';
import { REP_CAUSES } from '../sim/repCause';
import { reputationChip } from './reputation';
import { snap } from '@/core/ui/testdata';

const split = { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [2] };

/** The tooltip while a Compute client of PC 2 waits too long. */
const titleAt = (level: number, cable?: string, mode: 'on' | 'hand' = 'hand'): string =>
  reputationChip(
    snap({
      sharing: { mode, split, idle: null },
      reputation: 0.5,
      reputationReason: 'waiting',
      reputationWait: { client: 'compute', machine: 'PC 2', ...(cable === undefined ? {} : { cable }) },
      level: { ...snap().level, level },
    }),
  ).title;

const lowFor = (reputationReason: 'full' | 'waiting' | 'declined') =>
  reputationChip(snap({ reputation: 0.8, reputationReason }));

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

  it('with more than one machine it says who waits and where, and leaves what helps to the next step', () => {
    for (const title of [titleAt(14), titleAt(11), titleAt(14, undefined, 'on')]) {
      expect(title).toContain('a Compute client of PC 2.');
      expect(title).not.toMatch(/You can|raise|share/u);
    }
  });

  it('names the cable that holds back the files', () => {
    expect(titleAt(15, 'PC 1')).toContain('The files come slowly through the cable of PC 1.');
  });

  it('leads to the Jobs window for a reason that a part takes away, and for no other', () => {
    expect(lowFor('waiting').jobs).toBe(true);
    expect(lowFor('full').title).toContain('Click to see what helps.');
    expect(lowFor('declined').jobs).toBe(false);
    expect(lowFor('declined').title).not.toContain('Click');
    expect(reputationChip(snap({ reputation: 1.1, reputationReason: null })).jobs).toBe(false);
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
