// What a server's movements report as they pass their marks (touches.ts), whoever drives the pose.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cueForContact } from '@/app/audio/contactCues';
import * as contacts from '@/app/audio/contacts';
import * as poses from './poses';
import { takeLeads, takePose } from './touches';

type Pose = Partial<poses.ServerPose>;
const { shutPose } = poses;

let heard: contacts.Contact[] = [];
beforeEach(() => {
  heard = [];
  contacts.hearContacts((c) => {
    heard.push(c);
  });
});
afterEach(() => {
  contacts.hearContacts(null);
});

const cues = (): (string | undefined)[] => heard.map((c) => cueForContact(c)?.id);

/** The steps, each at `u` of its way: the second of the parts that there are several of. */
const WAYS: Readonly<Record<poses.Step, (u: number) => Pose>> = {
  slide: (u) => ({ slide: u }),
  arm: (u) => ({ arm: u }),
  lid: (u) => ({ lid: u }),
  guide: (u) => ({ guide: u }),
  riser: (u) => ({ riser: u }),
  card: (u) => ({ card: [0, u] }),
  dimm: (u) => ({ dimm: [0, u] }),
  heatsink: (u) => ({ heatsink: [0, u] }),
  plate: (u) => ({ plate: [0, u] }),
  cpu: (u) => ({ cpu: [0, u] }),
  fan: (u) => ({ fan: [0, u] }),
  caddy: (u) => ({ caddy: [0, u] }),
  psu: (u) => ({ psu: [0, u] }),
};

/** One part of a server goes out and comes back in, in small steps; what is heard on each way. */
function toAndFro(way: (u: number) => Pose): { out: (string | undefined)[]; back: (string | undefined)[] } {
  const at = shutPose();
  takePose(at, way(0));
  const go = (from: number, to: number): (string | undefined)[] => {
    heard = [];
    for (let i = 1; i <= 60; i++) {
      takePose(at, way(from + ((to - from) * i) / 60));
    }
    return cues();
  };
  return { out: go(0, 1), back: go(1, 0) };
}

describe('a movement of a server', () => {
  it.each(Object.entries(WAYS))('%s is heard out and in', (_, way) => {
    const { out, back } = toAndFro(way);
    expect(out.length).toBeGreaterThan(0);
    expect(back.length).toBeGreaterThan(0);
  });

  it("has a sound at each touch (the PC's table has none for the `fix` of a stick or a card)", () => {
    const { card, dimm, ...own } = WAYS;
    for (const way of Object.values(own)) {
      const { out, back } = toAndFro(way);
      expect([...out, ...back]).not.toContain(undefined);
    }
    for (const way of [card, dimm]) {
      const { out, back } = toAndFro(way);
      expect([...out, ...back].filter((id) => id === undefined).length).toBeLessThanOrEqual(1);
    }
  });

  it('on the rails: screws, run, latch at the end; let go, run in, home, screws', () => {
    expect(toAndFro(WAYS.slide)).toStrictEqual({
      out: ['screw_out', 'rail_out', 'rail_latch'],
      back: ['rail_latch', 'rail_in', 'server_home', 'screw_in'],
    });
  });

  it('a heatsink has four screws, one after the other, and a stick is heard as in the PC', () => {
    const { out, back } = toAndFro(WAYS.heatsink);
    expect(out).toStrictEqual([...Array.from({ length: 4 }, () => 'screw_out'), 'metal_lift']);
    expect(back).toStrictEqual(['metal_set', ...Array.from({ length: 4 }, () => 'screw_in')]);
    expect(toAndFro(WAYS.dimm).out).toStrictEqual(['latch_open', 'slot_out']);
  });

  it('that is set at once, not moved, is silent', () => {
    const at = shutPose();
    takePose(at, {});
    takePose(at, { slide: 1, lid: 1, fan: [1, 1, 1, 1, 1] });
    takePose(at, shutPose());
    expect(heard).toStrictEqual([]);
  });

  it('a plug at its rear is heard as it comes free and as it is home, not on its way', () => {
    takeLeads([0, 0, 0], [0.1, 0, 0]);
    takeLeads([0.1, 0, 0], [0.2, 0, 0.1]);
    takeLeads([0.1, 0, 0.1], [0, 0, 0]);
    takeLeads([1, 1, 1], [0, 1, 0]);
    expect(heard).toStrictEqual([
      { what: 'plug', cable: 'cord:psu-bay0', at: 'out' },
      { what: 'plug', cable: 'lan', at: 'out' },
      { what: 'plug', cable: 'cord:psu-bay0', at: 'in' },
      { what: 'plug', cable: 'lan', at: 'in' },
    ]);
  });

  it('is heard too when its hands write in the very pose they hand over', () => {
    const at = shutPose(),
      mine = shutPose();
    takePose(at, mine);
    for (let i = 1; i <= 30; i++) {
      mine.caddy[3] = i / 30;
      takePose(at, mine);
    }
    expect(cues()).toStrictEqual(['caddy_out']);
  });
});
