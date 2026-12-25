// The one gesture that every drag follows (`follow`): the game's, a cable's on Build my PC's stage, and a part's there (with a slop).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { follow } from './gesture';

let page = new EventTarget();
/** A window event with a pointer's fields. */
const send = (type: string, x = 0, id = 1): void => {
  page.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: 0 }));
};

beforeEach(() => {
  page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** A press at 0 followed, with every call written down. */
function press(slop: boolean): { log: string[]; cancel: () => void } {
  const log: string[] = [];
  const cancel = follow(
    { id: 1, cx: 0, cy: 0, target: null },
    {
      start: () => {
        log.push('start');
      },
      move: ({ cx }) => {
        log.push(`move ${cx}`);
      },
      finish: ({ cx, cancelled }) => {
        log.push(`${cancelled ? 'cancel' : 'drop'} ${cx}`);
      },
      ...(slop
        ? {
            slop: {
              px: 6,
              click: () => {
                log.push('click');
              },
            },
          }
        : {}),
    },
  );
  return { log, cancel };
}

describe('the gesture of a drag', () => {
  it('starts at once, follows its own pointer only, and ends once', () => {
    const { log, cancel } = press(false);
    send('pointermove', 5, 2);
    send('pointermove', 9);
    send('pointerup', 12);
    send('pointermove', 20);
    cancel();
    expect(log).toStrictEqual(['start', 'move 0', 'move 9', 'drop 12']);
  });

  it('is called off by its caller, at the last place', () => {
    const { log, cancel } = press(false);
    send('pointermove', 9);
    cancel();
    expect(log.at(-1)).toBe('cancel 9');
  });

  it.each(['pointercancel', 'blur'])('is called off by a %s, at the last place', (type) => {
    const { log } = press(false);
    send('pointermove', 9);
    send(type, 9);
    expect(log.at(-1)).toBe('cancel 9');
  });

  it('with a slop is a click until it moves that far', () => {
    const click = press(true);
    send('pointermove', 5);
    send('pointerup', 5);
    expect(click.log).toStrictEqual(['click']);
    const drag = press(true);
    send('pointermove', 7);
    send('pointerup', 8);
    expect(drag.log).toStrictEqual(['start', 'move 7', 'drop 8']);
    const off = press(true);
    off.cancel();
    send('pointerup', 0);
    expect(off.log).toStrictEqual([]);
  });
});
