// The rack's battery supply, 2 units (docs/render/rack.md "The gear"): its shell with the display and the button in front, its outlets at the rear, its lid, its
// cover and its two trays, each with its way out (`moves.ts`). Its board is built when the lid first comes off.
import { Group } from 'three';
import { RACK_BATTERY, batteryMinutes } from '@/features/board/sim/rackbattery';
import { batteryInside } from './batteryinside';
import { BAY, TRAY, batteryCover, batteryTray } from './batterytray';
import { batteryRear, batteryFace, batteryLamps } from './batteryshell';
import { LAMP, Lamps } from './lamps';
import { LitPanel, bar, word } from './panel';
import { EARS, UNIT, block, debossMat, decalTop, mirrored, mm, perforatedFlatRun, screws, settled } from './parts';
import type * as partsTypes from './parts';
import { EarMount, LoosePart } from './hands';
import type { BatteryState } from './state';

/** The supply: its chassis, its depth (mm). It fits the half rack too. */
export const BATTERY = { w: 438, h: 2 * UNIT - 0.8, d: 376, sheet: 1.2 } as const;
const SPIN = 40,
  LIT = 1.4,
  TITLES = { off: '', line: 'ON LINE', battery: 'ON BATTERY', charging: 'CHARGING' } as const;

/** Its way out of the rack, its lid's, its cover's, its two trays' (0 to 1 each). */
export interface BatteryPose {
  out?: number;
  open?: number;
  cover?: number;
  trays?: readonly [number, number];
}

function lidOf(L: partsTypes.Looks): Group {
  const g = new Group(),
    { w, h, d, sheet } = BATTERY;
  g.name = 'battery supply lid';
  g.add(block({ x: [-w / 2, w / 2], y: [h - sheet, h], z: [-d, -1] }, L.satin, 0.4));
  const vents = perforatedFlatRun(mm(h), [[mm(40), mm(200), mm(-d + 24), mm(-d + 74)]], 'slot', mm(7), 0x4e_53_60, {
    metal: 0.6,
  });
  g.add(...vents.children);
  g.add(decalTop(-mm(h) - 2, mm(-170), mm(-50), -mm(80), -mm(50), debossMat('battery-lid', 'raiden', 512, 128)));
  return g;
}

export class RackBattery {
  /** In the frame of its place in the rack. */
  readonly root = new Group();
  readonly lid: LoosePart;
  readonly cover: LoosePart;
  readonly trays: readonly [LoosePart, LoosePart];
  readonly lamps = new Lamps(batteryLamps());
  readonly display = new LitPanel({ x: 98, y: 52, z: EARS.t + 1.3, w: 92, h: 42 });
  inside: Group | null = null;
  rotors: Group[] = [];
  private readonly mount: EarMount;

  constructor(private readonly L: partsTypes.Looks) {
    const shell = new Group(),
      { w, h, d, sheet } = BATTERY,
      wall = { x: [w / 2 - sheet, w / 2] as const, y: [0, h - sheet] as const, z: [-d, 0] as const };
    this.root.name = 'rack battery supply';
    this.mount = new EarMount(shell, { h, hole: BAY }, L);
    shell.add(
      block({ x: [-w / 2, w / 2], y: [0, sheet], z: [-d, 0] }, L.satin),
      block(wall, L.satin),
      block(mirrored(wall), L.satin),
      // (the bay's walls: beside the board, and behind the trays)
      block({ x: [BAY.x[1], BAY.x[1] + 1.2], y: [sheet, h - sheet], z: [BAY.z[0], 0] }, L.steel),
      block({ x: [BAY.x[0], BAY.x[1]], y: [sheet, h - sheet], z: [BAY.z[0] - 1.2, BAY.z[0]] }, L.steel),
      batteryFace(L),
      batteryRear(L, d),
    );
    const lid = settled(lidOf(L)),
      spots = [-1, 1].flatMap((s) => [-24, -d + 14].map((z) => ({ x: mm(s * (w / 2 - 8)), y: mm(h), z: mm(z) }))),
      lidScrews = screws(spots, 'y+', mm(3), L.bright),
      tray = (k: 0 | 1): LoosePart =>
        new LoosePart(batteryTray(k, L), { move: 'tray', seat: [mm(TRAY.x[k]), mm(TRAY.y0), 0] });
    lid.add(lidScrews);
    this.lid = new LoosePart(lid, { move: 'lid', screws: lidScrews, away: true });
    this.cover = new LoosePart(batteryCover(L), { move: 'cover', seat: [0, 0, mm(EARS.t)], away: true });
    this.trays = [tray(0), tray(1)];
    this.root.add(settled(shell), lid, this.cover.part, ...this.trays.map((o) => o.part), this.mount.screws);
    this.root.add(this.lamps.mesh, this.display.mesh);
    this.pose({});
  }

  pose({ out = 0, open = 0, cover = 0, trays = [0, 0] }: BatteryPose): void {
    this.mount.draw(this.root, out);
    this.lid.to(open);
    this.cover.to(cover);
    this.trays[0].to(trays[0]);
    this.trays[1].to(trays[1]);
    if (open > 0 && !this.inside) {
      const { root, rotors } = batteryInside(this.L, -BATTERY.d);
      this.inside = settled(root);
      this.rotors = rotors.map((r) => settled(r));
      this.root.add(this.inside);
    }
    if (this.inside) {
      this.inside.visible = open > 0;
    }
  }

  /** Its display, its lights and its fans at the time `t` (seconds). */
  run(t: number, s: BatteryState): void {
    const on = s.mode !== 'off',
      beat = Math.floor(t / 0.5) % 2 === 0;
    this.lamps.set(0, LAMP.green, s.mode === 'line' || s.mode === 'charging' ? LIT : 0);
    this.lamps.set(1, LAMP.amber, s.mode === 'battery' || (s.mode === 'charging' && beat) ? LIT : 0);
    this.lamps.set(2, LAMP.red, on && s.worn && beat ? LIT : 0);
    this.lamps.set(3, s.mode === 'battery' ? LAMP.amber : LAMP.cyan, on ? LIT * 0.8 : 0);
    this.lamps.set(4, LAMP.green, on ? LIT : 0);
    this.say(s);
    for (const r of this.rotors) {
      r.rotation.z = on ? -t * SPIN * (s.mode === 'line' ? 0.5 : 1) : r.rotation.z;
    }
  }

  private say(s: BatteryState): void {
    const load = s.watts / RACK_BATTERY.watts,
      health = s.worn ? RACK_BATTERY.worn : 1,
      min = Math.floor(batteryMinutes(s.watts, { charge: s.charge, health })),
      pct = Math.round(s.charge * 100),
      title = s.worn && s.mode === 'line' ? 'REPLACE BATTERY' : TITLES[s.mode],
      amber = s.mode === 'battery' || s.worn;
    this.display.say(s.mode === 'off' ? '' : [title, pct, Math.round(s.watts / 10), min].join('/'), (c) => {
      const main = amber ? '#ffb547' : '#58e08a',
        dim = '#8fb6c4';
      word(c, title, { x: 4, y: 7, size: 6.6, color: main });
      word(c, `${Math.min(min, 999)} min`, { x: 88, y: 7, size: 6.6, color: '#e8f6fb', align: 'right' });
      word(c, 'LOAD', { x: 4, y: 18, size: 4, color: dim });
      bar(c, load, { x: 20, y: 15.5, w: 46, h: 5, color: load > 0.9 ? '#ff5a78' : '#3be3ff' });
      word(c, `${Math.round(s.watts / 10) * 10} W`, { x: 88, y: 18, size: 4.6, color: '#e8f6fb', align: 'right' });
      word(c, 'BATT', { x: 4, y: 27, size: 4, color: dim });
      bar(c, s.charge, { x: 20, y: 24.5, w: 46, h: 5, color: pct < 25 ? '#ff5a78' : main });
      word(c, `${pct} %`, { x: 88, y: 27, size: 4.6, color: '#e8f6fb', align: 'right' });
      word(c, s.mode === 'battery' ? 'IN 0 V   OUT 120 V' : 'IN 121 V   OUT 120 V', {
        x: 4,
        y: 37,
        size: 4,
        color: dim,
      });
    });
  }
}
