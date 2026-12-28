import { describe, expect, it } from 'vitest';
import { checkSite, restoreSite, savedSite } from '@/worker/game/site/siteSave';
import { Site } from '@/worker/game/site/site';
import { deliverSite } from './siteOffers';

const room = (): Site => new Site({ depthOf: () => 380, wallCut: () => false });

/** A room with all that it can have. */
function full(): Site {
  const site = room();
  site.racks.place('half');
  site.racks.add({ kind: 'battery' }, { rack: 'half' });
  const battery = site.power.battery('half');
  Object.assign(battery ?? {}, { charge: 0.25, health: 0.9, circuit: 'room' });
  deliverSite(site, 'circuit20');
  deliverSite(site, 'aircon1');
  site.power.breakers.room.closed = false;
  site.power.feeds.set(3, { 1: 'battery' });
  site.power.waiting.add(3);
  site.climate.airC = 27.5;
  site.climate.wattTicks = 7200;
  return site;
}

describe('the room in a save', () => {
  it('writes nothing for a room as every game starts with it', () => {
    expect(savedSite(room())).toStrictEqual({});
  });

  it('comes back as it was, with a cold wire', () => {
    const { site: saved } = savedSite(full());
    checkSite({ site: saved });
    const back = room();
    restoreSite(back, saved);
    expect(savedSite(back)).toStrictEqual({ site: saved });
    expect(back.power.breakers.room).toStrictEqual({ closed: false, heat: 0 });
    expect(back.climate.airCon).toMatchObject({ model: 'aircon1', on: true, targetC: 25, circuit: 'rack' });
    expect(back.power.battery('half')).toMatchObject({ charge: 0.25, health: 0.9, circuit: 'room' });
  });

  it('keeps the way to the last goal once it is in sight, and what the room does after it', () => {
    const site = room();
    site.power.part = 0.05;
    expect(savedSite(site)).toStrictEqual({});
    Object.assign(site.power, { part: 1 / 3, held: 90 });
    const { site: saved } = savedSite(site);
    expect(saved?.power).toStrictEqual({ part: 0.3333, held: 90 });
    checkSite({ site: saved });
    const back = room();
    restoreSite(back, saved);
    expect(back.power).toMatchObject({ part: 0.3333, held: 90, fullAt: null });
    Object.assign(site.power, { fullAt: 70, held: 0 });
    expect(savedSite(site).site?.power).toStrictEqual({ full: 70, part: 0.3333 });
  });

  it('keeps a part of any size once a rack stands', () => {
    const site = room();
    site.racks.place('half');
    site.power.part = 0.03;
    const { site: saved } = savedSite(site);
    checkSite({ site: saved });
    const back = room();
    restoreSite(back, saved);
    expect(back.power.part).toBe(0.03);
  });

  it('takes a save from when the goal was 3,000 W: a reached goal stays reached, and its mean goes', () => {
    const old = { power: { full: 70, mean: 2650 } },
      back = room();
    checkSite({ site: old });
    restoreSite(back, old);
    expect(back.power).toMatchObject({ fullAt: 70, part: 0, held: 0 });
  });

  it('names the air conditioner only when it is not the split unit, as the old saves had it', () => {
    const site = full();
    expect(savedSite(site).site?.climate?.airCon).toStrictEqual({ on: true, targetC: 25, circuit: 'rack' });
    deliverSite(site, 'aircon2');
    const { site: saved } = savedSite(site);
    checkSite({ site: saved });
    const back = room();
    restoreSite(back, saved);
    expect(back.climate.airCon?.model).toBe('aircon2');
  });

  it('refuses what no game writes', () => {
    const bad: unknown[] = [
      5,
      { power: { off: ['garage'] } },
      { power: { feeds: { 3: { 0: 'garage' } } } },
      { power: { waiting: ['x'] } },
      { power: { batteries: { 1: { charge: 2, health: 1 } } } },
      { power: { batteries: { 1: { charge: 1, health: 1, circuit: 'battery' } } } },
      { power: { part: 'much' } },
      { power: { held: -1 } },
      { climate: { airC: 500 } },
      { climate: { airC: 25, airCon: { on: true, targetC: 2, circuit: 'room' } } },
      { climate: { airC: 25, airCon: { on: true, targetC: 20, circuit: 'room', model: 'aircon9' } } },
    ];
    for (const site of bad) {
      expect(() => {
        checkSite({ site });
      }).toThrow(/site/u);
    }
  });
});
