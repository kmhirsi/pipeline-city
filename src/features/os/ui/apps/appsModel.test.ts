import { describe, expect, it } from 'vitest';
import { balancerAccount, machineAccount } from '@/core/ui/testdata.fleet';
import { balancerOffer } from './appsModel';

const PC1 = machineAccount({ id: 1 }),
  PC2 = machineAccount({ id: 2, powered: false });
const facts = { b: balancerAccount(), m: PC1, machines: [PC1, PC2], money: 500, level: 11 };

describe('the load balancer to get', () => {
  it('is locked before level 11, with its price and what it needs', () => {
    expect(balancerOffer({ ...facts, b: null, level: 10 })).toStrictEqual({
      button: 'Locked',
      can: false,
      price: '$300',
      needs: 'Needs a second machine, OS 2 and 32K of memory.',
      note: 'Opens at level 11.',
      tone: 'warn',
    });
  });

  it('needs a second machine, the part it lacks, and the money', () => {
    expect(balancerOffer({ ...facts, b: null, machines: [PC1] }).note).toContain('With one machine');
    const old = balancerAccount({ blocks: { 1: 'needs OS 2 or later' } });
    expect(balancerOffer({ ...facts, b: old })).toMatchObject({
      can: false,
      note: 'PC 1 needs OS 2 or later.',
      need: 'os',
    });
    expect(balancerOffer({ ...facts, money: 120.7 })).toMatchObject({ can: false, note: 'You have $120.' });
  });

  it('is bought once, says that the machine starts again, and moves for nothing', () => {
    expect(balancerOffer(facts)).toMatchObject({ button: 'Buy', can: true, note: 'This restarts PC 1.', tone: '' });
    const mine = { ...facts, money: 0 };
    expect(balancerOffer({ ...mine, b: balancerAccount({ owned: true }) })).toMatchObject({
      button: 'Install',
      price: 'Yours',
      can: true,
    });
    expect(balancerOffer({ ...mine, m: PC2, b: balancerAccount({ owned: true, machine: 1 }) })).toMatchObject({
      button: 'Move here',
      can: true,
      note: 'It runs on PC 1 now. ',
    });
  });
});
