import { describe, expect, it } from 'vitest';
import type { NetPanelModel } from './netui';
import { netSay } from './netSay';

const model = (over: Partial<NetPanelModel>): NetPanelModel => ({
  chip: { text: 'Link up', level: 'ok', title: '' },
  reason: null,
  ladder: { segs: [], binding: 'router', downMbps: 100, upMbps: 20, clients: 2 },
  advice: 'The router is the slowest link: a faster router speeds it up.',
  clients: { busy: 0, max: 2 },
  uploadLimit: null,
  uploadsWaiting: 0,
  stages: [],
  offers: [],
  transfers: [],
  spooled: [],
  spool: null,
  usb: null,
  retiredKeys: 0,
  delivered: 0,
  addrs: { rows: [], nat: [] },
  stack: null,
  ...over,
});

describe('the first line of the Network tab', () => {
  it('a link that works has nothing to press', () => {
    expect(netSay(model({}), () => true)).toMatchObject({ tone: 'ok', go: null });
  });

  it('a full link leads to the slowest piece, when the shop has a better one', () => {
    const full = model({ uploadsWaiting: 2 });
    expect(netSay(full, () => true)).toMatchObject({ tone: 'warn', go: { kind: 'router' } });
    expect(netSay(full, () => false).go).toBeNull();
  });

  it('a link that is down says why', () => {
    const down = model({ chip: { text: 'Link down', level: 'bad', title: '' }, reason: 'the PC is off' });
    expect(netSay(down, () => true)).toMatchObject({ tone: 'bad', text: 'The PC is off.' });
  });
});
