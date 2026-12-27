import { afterEach, describe, expect, it, vi } from 'vitest';
import * as commands from '@/app/commands';
import * as state from './serversState';

vi.mock(import('@/app/commands'), async (load) => ({
  ...(await load()),
  rackAdd: vi.fn<typeof commands.rackAdd>(),
  rackMove: vi.fn<typeof commands.rackMove>(),
}));

afterEach(() => {
  state.letGo();
  vi.clearAllMocks();
});

describe('two clicks', () => {
  it('a second click on the same thing puts it back', () => {
    state.take({ buy: 'blank' });
    state.take({ buy: 'blank' });
    expect(state.held.value).toBeNull();
    state.take({ id: 3 });
    state.take({ id: 4 });
    expect(state.held.value).toStrictEqual({ id: 4 });
  });

  it('a new piece is bought into its place, and the hand is empty again', () => {
    state.take({ buy: 'switch' });
    state.put({ rack: 'half', unit: 7 });
    expect(commands.rackAdd).toHaveBeenCalledExactlyOnceWith('switch', 'half', 7);
    expect(state.held.value).toBeNull();
  });

  it('gear that moves stays picked, so its card stays open', () => {
    state.take({ id: 3 });
    state.put({ rack: 'full', unit: 12 });
    expect(commands.rackMove).toHaveBeenCalledExactlyOnceWith(3, 'full', 12);
    expect(state.held.value).toStrictEqual({ id: 3 });
  });

  it('an empty hand puts nothing', () => {
    state.put({ rack: 'half', unit: 1 });
    expect(commands.rackAdd).not.toHaveBeenCalled();
    expect(commands.rackMove).not.toHaveBeenCalled();
  });
});
