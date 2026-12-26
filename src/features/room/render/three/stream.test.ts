import { describe, expect, it } from 'vitest';
import { Stream } from './stream';

describe('a stream of the room’s builders', () => {
  it('stands after a kept sheet where it stands after a sheet painted again', () => {
    const fresh = new Stream(29),
      stream = new Stream(29);
    let sheet: number[] | null = null;
    const once = stream.paced(() => (sheet ??= [stream.next(), stream.next(), stream.next()]));
    for (let room = 0; room < 3; room++) {
      expect(once()).toHaveLength(3);
      for (let i = 0; i < 3; i++) {
        fresh.next();
      }
      expect(stream.next()).toBe(fresh.next());
    }
  });
});
