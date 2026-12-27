import { afterEach, describe, expect, it } from 'vitest';
import { fitting } from '@/app/interaction';
import { snap } from '@/core/ui/testdata';
import { pcStatus } from './pcStatus';

const PC = { id: 1, name: 'PC 1' };

describe("the PC's tag", () => {
  afterEach(() => {
    fitting.value = false;
  });

  it('says that a new board or case is on its way in, and no ring counts', () => {
    fitting.value = true;
    expect(pcStatus(snap(), PC, [])).toMatchObject({ name: 'PC 1', word: 'Fitting…', tone: 'busy', ring: null });
  });

  it('gives the state of the PC when nothing is on its way', () => {
    expect(pcStatus(snap(), PC, []).word).not.toBe('Fitting…');
  });
});
