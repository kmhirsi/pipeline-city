import { assert, describe, expect, it } from 'vitest';
import { STEPS } from './tutorial';
import { pagesOf } from './dialogue';

const textOf = (s: (typeof STEPS)[number]): string => (s as { text?: string }).text ?? '';

describe('the tutorial cards', () => {
  it('give every step a title and text', () => {
    for (const s of STEPS) {
      assert.isNotEmpty(s.title, s.id);
      assert.isNotEmpty((s as { text?: string }).text, s.id);
    }
  });

  it('keep what to do now in one short line, in view whatever page the player reads', () => {
    // (the cards with a button say it in their text; the last card has a live goal)
    const button = new Set(['welcome', 'money', 'reputation', 'level', 'done']);
    for (const s of STEPS.filter((x) => !button.has(x.id))) {
      assert.isNotEmpty(s.todo, s.id);
      expect(s.todo?.length, `what to do in ${s.id}`).toBeLessThanOrEqual(70);
      expect(s.text, `the text of ${s.id}`).not.toMatch(/\b(?:Drag|Click|Open the Shop|Press)\b/u);
    }
  });

  it('keep every dialogue page short enough for the card (a long sentence would make the box jump)', () => {
    for (const s of STEPS) {
      for (const p of pagesOf(textOf(s))) {
        expect(p.length, `${s.id}: ${p}`).toBeLessThanOrEqual(140);
      }
    }
  });
});
