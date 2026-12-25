// What a machine built beside the shown one tells the live dies waits, then plays in order.
import { describe, expect, it, vi } from 'vitest';
import { ChipQueue } from './chipqueue';

/** The dies, as a machine sees them: they note each call. */
function dies() {
  const said: string[] = [],
    note = (what: string) => vi.fn<() => void>(() => void said.push(what));
  return {
    said,
    setScene: note('scene'),
    patchScene: note('patch'),
    setRouter: note('router'),
    face: note('face'),
    traces: note('traces'),
  };
}

describe('a machine built aside', () => {
  it('tells the dies nothing until it takes the old one’s place, then all of it in order, once', () => {
    const q = new ChipQueue(),
      to = dies();
    q.setScene(null);
    q.setRouter(null);
    q.patchScene(null, []);
    expect(to.said).toStrictEqual([]);
    q.play(to);
    q.play(to);
    expect(to.said).toStrictEqual(['scene', 'router', 'patch']);
    expect(to.patchScene).toHaveBeenCalledWith(null, []);
  });
});
