// The keys of a message that holds the clock (kit/heldFocus.ts). No DOM in these tests: a small fake box and document.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heldKey, trapTab } from './heldFocus';

interface FakeButton {
  focus: () => void;
  click: () => void;
}
const page: { activeElement: unknown } = { activeElement: null };
const pressed: string[] = [];
const button = (name: string): FakeButton => {
  const self: FakeButton = {
    focus: () => {
      page.activeElement = self;
    },
    click: () => {
      pressed.push(name);
    },
  };
  return self;
};
const no = button('Not now');
const yes = button('Start the lesson');

/** A message with two buttons: the second is the main one. */
function fakeBox(): HTMLElement {
  const box: unknown = {
    querySelector: (sel: string) => (sel === 'button.primary' ? yes : null),
    querySelectorAll: () => [no, yes],
    contains: (x: unknown) => x === no || x === yes,
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the test's stand-in for the element: only what the code calls
  return box as HTMLElement;
}
const box = fakeBox();

function key(name: string, more: Partial<KeyboardEvent> = {}): KeyboardEvent {
  const e: unknown = { key: name, preventDefault: vi.fn<() => void>(), ...more };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the test's stand-in for the event: only what the code reads
  return e as KeyboardEvent;
}
const close = (): void => {
  pressed.push('close');
};

beforeEach(() => {
  page.activeElement = null;
  pressed.length = 0;
  vi.stubGlobal('document', page);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the keys of a message that holds the clock', () => {
  it('Escape closes it once, and no other listener gets the key', () => {
    expect(heldKey(key('Escape'), box, close)).toBe(true);
    expect(heldKey(key('Escape', { repeat: true }), box, close), 'a held key does nothing more').toBe(true);
    expect(pressed).toStrictEqual(['close']);
  });

  it('Enter presses the main button when the focus is elsewhere, and leaves a focused button to the browser', () => {
    expect(heldKey(key('Enter'), box, close)).toBe(true);
    expect(pressed).toStrictEqual(['Start the lesson']);
    no.focus();
    expect(heldKey(key('Enter'), box, close)).toBe(false);
    expect(pressed).toStrictEqual(['Start the lesson']);
  });

  it('leaves the other keys, and a key with Ctrl, to the page', () => {
    expect(heldKey(key('a'), box, close)).toBe(false);
    expect(heldKey(key('Escape', { ctrlKey: true }), box, close)).toBe(false);
    expect(heldKey(key('Escape'), null, close), 'no message, no keys').toBe(false);
    expect(pressed).toStrictEqual([]);
  });

  it('Tab stays in the message, both ways, and comes back from outside it', () => {
    yes.focus();
    trapTab(key('Tab'), box);
    expect(page.activeElement).toBe(no);
    trapTab(key('Tab', { shiftKey: true }), box);
    expect(page.activeElement).toBe(yes);
    page.activeElement = null;
    trapTab(key('Tab'), box);
    expect(page.activeElement).toBe(no);
  });
});
