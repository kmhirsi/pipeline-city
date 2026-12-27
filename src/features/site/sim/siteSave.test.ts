import { describe, expect, it } from 'vitest';
import { Site } from './site';
import { deliverSite } from './siteOffers';
import { checkSite, restoreSite, saveSite } from './siteSave';

const full = (): Site => {
  const site = new Site();
  deliverSite(site, 'circuit20');
  deliverSite(site, 'aircon1');
  site.power.breakers.room.closed = false;
  site.power.feeds.set(3, { 1: 'room' });
  site.power.waiting.add(3);
  site.climate.airC = 27.5;
  site.climate.wattTicks = 7200;
  return site;
};

describe('the room in a save', () => {
  it('writes nothing for a room as every game starts with it', () => {
    expect(saveSite(new Site())).toStrictEqual({});
  });

  it('comes back as it was, with a cold wire', () => {
    const { site: saved } = saveSite(full());
    checkSite(saved);
    const back = new Site();
    restoreSite(back, saved);
    expect(saveSite(back)).toStrictEqual({ site: saved });
    expect(back.power.breakers.room).toStrictEqual({ closed: false, heat: 0 });
    expect(back.climate.airCon).toMatchObject({ on: true, targetC: 25, circuit: 'rack' });
  });

  it('refuses what no game writes', () => {
    const bad: unknown[] = [
      5,
      { power: { off: ['garage'] } },
      { power: { feeds: { 3: { 0: 'garage' } } } },
      { power: { waiting: ['x'] } },
      { climate: { airC: 500 } },
      { climate: { airC: 25, airCon: { on: true, targetC: 2, circuit: 'room' } } },
    ];
    for (const site of bad) {
      expect(() => {
        checkSite(site);
      }).toThrow(/site/u);
    }
  });
});
