import { describe, expect, it } from 'vitest';
import { newsOf } from './leveluiNews';

const texts = (level: number): string[] => newsOf(level).map((n) => n.text);

describe('what a new level changes besides its parts', () => {
  it('says how much more each job pays than at the level before', () => {
    expect(texts(3)).toStrictEqual(['Every job pays 11% more']);
  });

  it('names the new clients and what opens on the laptop', () => {
    expect(texts(4)).toStrictEqual([
      'Every job pays 11% more',
      'New clients: Web',
      'Your laptop now keeps the accounts',
    ]);
    expect(texts(5)).toContain('New clients: Calculation, Scans and Database');
    expect(texts(6)).toContain('Other workshops now want your clients');
    expect(texts(14)).toContain('The Servers page opens on your laptop');
  });

  it('warns at each level from 6 to 10, where slow work costs more, that the clients are no longer friends', () => {
    const warned = Array.from({ length: 18 }, (_, i) => i + 1).filter((l) =>
      newsOf(l).some((n) => n.id === 'patience'),
    );
    expect(warned).toStrictEqual([6, 7, 8, 9, 10]);
  });

  it('has nothing to say at the first level', () => {
    expect(newsOf(1)).toStrictEqual([]);
  });
});
