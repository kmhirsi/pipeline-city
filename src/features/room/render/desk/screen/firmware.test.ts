import { describe, expect, it } from 'vitest';
import { firmwareModel, stepped } from './firmware';

describe('firmwareModel', () => {
  it('takes POST apart: the maker, the checks without their OK', () => {
    const m = firmwareModel('PCH BIOS 1.0\n\nCPU OK\nRAM 64K OK', 0.5);
    expect(m.maker).toBe('PCH BIOS 1.0');
    expect(m.checks).toStrictEqual(['CPU', 'RAM 64K']);
    expect([m.title, m.tone, m.progress]).toStrictEqual(['', 'plain', 0.5]);
  });

  it('puts the state in large type, with its tone and the lines that belong to it', () => {
    const none = firmwareModel('PCH BIOS 1.0\nNO BOOT MEDIA\nINSERT A JOB KEY', null);
    expect([none.title, none.tone]).toStrictEqual(['NO BOOT MEDIA', 'warn']);
    expect(none.lines).toStrictEqual(['INSERT A JOB KEY']);
    expect(none.progress).toBeNull();
    expect(firmwareModel('JOB DONE', null).tone).toBe('ok');
  });

  it('keeps all of an error, cut into lines the screen can hold', () => {
    const why = 'THE CPU AND THE BOARD DO NOT HAVE THE SAME SOCKET',
      m = firmwareModel(`POST FAILED: ${why}`, null);
    expect([m.title, m.tone]).toStrictEqual(['POST FAILED', 'bad']);
    expect(m.lines.length).toBeGreaterThan(1);
    expect(m.lines.join('').replaceAll(' ', '')).toBe(why.replaceAll(' ', ''));
  });

  it("keeps the last lines of a job's output", () => {
    const m = firmwareModel(['RUNNING JOB', ...Array.from({ length: 12 }, (_, i) => `line ${i}`)].join('\n'), null);
    expect(m.lines).toHaveLength(6);
    expect(m.lines.at(-1)).toBe('line 11');
  });

  it('steps the progress, so that a load draws the screen a few times and not at each tick', () => {
    const seen = new Set(Array.from({ length: 1000 }, (_, i) => stepped(i / 999)));
    expect(seen.size).toBe(25);
    expect([stepped(-1), stepped(2)]).toStrictEqual([0, 1]);
  });
});
