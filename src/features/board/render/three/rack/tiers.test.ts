// The forms of a server's tiers (docs/render/rack.md "The tiers"): each part of the ladder has a form of its own, and a place with no part keeps the first model.
import { describe, expect, it } from 'vitest';
import { SERVER_SPECS, allOfKind } from '@/features/board/sim/specs';
import { SERVER_BOARDS } from '@/features/board/sim/serverTakes';
import { cageForm, jackOf, jacksOf } from '../niccuspec';
import { stickChips } from '../ramboard3d';
import { stickLook } from '../ramspec3d';
import * as tiers from './tiers';

/** The `visual` keys of a server's parts of a kind. */
const visuals = (kind: string): string[] => SERVER_SPECS.filter((s) => s.kind === kind).map((s) => s.visual);
/** How many forms a kind's tiers have: as many as it has tiers, when no two are the same. */
const forms = (kind: string, form: (visual: string) => unknown): number =>
  new Set(visuals(kind).map((v) => JSON.stringify(form(v)))).size;
/** How many chips of a kind a server's stick has. */
const chips = (visual: string, kind: string): number => stickChips(visual, true).filter((c) => c.kind === kind).length;

describe('the tiers of a server', () => {
  it('give each heatsink, fan and supply a form of its own', () => {
    expect(forms('cooler', tiers.sinkForm)).toBe(3);
    expect(forms('fan', tiers.fanForm)).toBe(3);
    expect(forms('psu', tiers.supplyForm)).toBe(3);
  });

  it('print the real watts and the real drive on the labels', () => {
    for (const s of allOfKind('psu').filter((p) => visuals('psu').includes(p.visual))) {
      expect(tiers.supplyForm(s.visual).watts, `${s.id} watts`).toBe(s.watts);
    }
    for (const s of allOfKind('storage').filter((d) => visuals('storage').includes(d.visual))) {
      const { label } = tiers.driveForm(s.visual);
      expect(label, `${s.id} label`).toMatchObject({ name: s.name, capacityBytes: s.capacityBytes });
    }
    expect(tiers.driveForm('hdd-server').hdd).toBe(true);
    expect(tiers.driveForm('ssd-server').hdd).toBe(false);
    expect(visuals('storage').filter((v) => tiers.isFastDrive(v))).toStrictEqual(['nvme-server']);
  });

  it('tell the second board from the first', () => {
    expect(SERVER_BOARDS.map((b) => tiers.secondBoard(b.visual))).toStrictEqual([false, true]);
  });

  it('keep the first model where no part is named', () => {
    expect(tiers.sinkForm()).toStrictEqual(tiers.sinkForm('heatsink-server-2'));
    expect(tiers.fanForm()).toStrictEqual({ tier: 1, guard: false, twin: false });
    expect(tiers.supplyForm()).toStrictEqual({ watts: 800, vented: false, fine: false });
  });
});

describe('the sticks and the cards of a server', () => {
  it('give every network card two cages, the narrow ones for one lane', () => {
    expect(visuals('nic').map((v) => cageForm(v))).toStrictEqual(['sfp', 'sfp', 'qsfp']);
    for (const v of visuals('nic')) {
      const [a = 0, b = 0, ...more] = jacksOf(v, 0);
      expect(more).toStrictEqual([]);
      expect(b - a, `${v}: the cages do not touch`).toBeGreaterThan(jackOf(v).w);
    }
    expect(jackOf('nic-server-10g').w).toBeLessThan(jackOf('nic-server-100g').w);
  });

  it('put a data buffer under each data chip of a multiplexed stick, and on no other', () => {
    expect(chips('dimm-mrdimm', 'db')).toBe(chips('dimm-mrdimm', 'dram'));
    expect(chips('dimm-rdimm4', 'db') + chips('dimm-rdimm5', 'db')).toBe(0);
    // a DDR5 stick has its own power chip
    expect(visuals('ram').map((v) => chips(v, 'pmic'))).toStrictEqual([0, 1, 1]);
    expect(visuals('ram').map((v) => stickLook(v))).toStrictEqual(['bare', 'bare', 'low']);
  });
});
