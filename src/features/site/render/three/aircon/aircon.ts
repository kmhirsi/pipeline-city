/* oxlint-disable import/max-dependencies -- the unit joins its model, its state, the refrigerant, the room's air and the words */
// The air conditioner in the room (SITE.md "The air conditioner in 3D"): its flaps and its fan by the heat that it moves; from near, or in the airflow overlay, the
// cover goes and its inside shows, with the refrigerant on its way through the wall and back; in the overlay the room's own air shows too.
import { Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { FanMotor } from '@/core/render/fanmotor';
import { fadeTree, screenPx } from '@/core/render/three/artlod';
import { disposeTree } from '@/core/render/three/geometry';
import { heatOf } from '@/core/render/three/thermal';
import type { AirTag } from '@/features/board/render/three/air/tagTypes';
import type { AirModel } from '@/features/site/sim/airUnits';
import { COOLER } from '@/features/room/render/three/backwall/plan';
import { cycleOf } from './cycle';
import type * as cycleTypes from './cycle';
import { showOn } from './display';
import { tagsOf } from './labels';
import { blows } from './look';
import type * as lookTypes from './look';
import { Loop } from './loop';
import { unitOf } from './model';
import type * as modelTypes from './model';
import { RoomStreams } from './streams';

/** The length of the unit on the screen (px) at which the cover begins to go and at which it is gone: by the eye alone, and in the overlay, which asks for the inside. */
const GOES = { near: [1150, 1500], overlay: [150, 260] } as const,
  /** What stays of it: a breath of its shape. */
  GHOST = 0.05,
  FADE_S = 0.4;
/** The drum fan and the fan outside (rad a second) at the least and at the most: a real drum runs at 1,200 turns a minute, which a screen cannot show. */
const DRUM = [1.6, 4.6] as const,
  ROTOR = [2.2, 6] as const;
/** The hot end of the scale of the refrigerant and of the coils (°C): a little over the compressor's gas at full work. */
const HOT_C = 88;
/** The words come when the unit is this long on the screen (px). */
const WORDS = 420;

const mix = ([a, b]: readonly [number, number], k: number): number => a + (b - a) * k;
const toward = (a: number, to: number, by: number): number => a + Math.sign(to - a) * Math.min(Math.abs(to - a), by);

/** What a frame of the picture is seen with. `H`: the view's height (px); `overlay`: the airflow overlay is on; `rackX`: the middle of the full rack that takes its cold air, null: none. */
export interface View {
  cam: threeTypes.PerspectiveCamera;
  H: number;
  overlay: boolean;
  rackX: number | null;
}

export class Aircon {
  /** The unit, and what it adds to the room (in the world's frame). */
  readonly root: Group;
  readonly room = new Group();
  private readonly unit: modelTypes.Unit;
  private readonly loop = new Loop();
  private readonly streams = new RoomStreams();
  private readonly fans = { drum: new FanMotor(), rotor: new FanMotor() };
  private readonly at = new Vector3(COOLER.x + COOLER.w / 2, -(COOLER.y + COOLER.h / 2), 0);
  private state: lookTypes.Look | null = null;
  private round: cycleTypes.Cycle | null = null;
  /** How much of the cover is there (0 to 1), where it goes, and the length of the unit on the screen. */
  private whole = 1;
  private want = 1;
  private long = 0;
  private overlay = false;
  private clock = 0;
  private dt = 0;

  constructor(readonly model: AirModel) {
    this.unit = unitOf(model);
    this.root = this.unit.root;
    this.at.z = this.root.position.z - COOLER.d;
    this.room.name = 'aircon air';
    this.loop.mesh.renderOrder = 1002;
    this.root.add(this.loop.mesh);
    this.room.add(this.streams.mesh);
    this.uncover();
  }

  set(look: lookTypes.Look): void {
    this.state = look;
    this.round = cycleOf({ load: look.load, slow: this.model === 'aircon2', roomC: look.roomC });
    this.streams.set(look, this.round);
  }

  /** The words of its inside, each at its place in the world; none while it does not show, or is too small to read. */
  tags(): AirTag[] {
    const { round, state } = this;
    return round && state && this.whole < 0.5 && this.long > WORDS ? tagsOf(round, state.load > 0, this.root) : [];
  }

  /** `dt` seconds go by. Returns whether anything of it moves. */
  frame(dt: number): boolean {
    const { state: s, unit: u, fans } = this;
    if (!s) {
      return false;
    }
    this.dt += dt;
    this.clock += dt;
    const on = blows(s),
      runs = s.load > 0,
      flaps = u.louvre.step(dt, on ? s.load : null),
      drum = fans.drum.step(dt, on ? mix(DRUM, s.load) : 0),
      rotor = fans.rotor.step(dt, runs ? mix(ROTOR, s.load) : 0),
      was = this.whole;
    u.drum.rotation.x += drum * dt;
    u.outside.rotor.rotation.z += rotor * dt;
    showOn(u.cover, s, this.clock);
    this.whole = toward(was, this.want, dt / FADE_S);
    if (this.whole !== was) {
      this.uncover();
    }
    this.glow(dt);
    const air = this.streams.step(dt, this.overlay);
    return flaps || drum > 0 || rotor > 0 || air || this.whole !== this.want || s.mode === 'limit';
  }

  /** The cover's fade, and what shows with it. */
  private uncover(): void {
    const { cover, lid, inside, outside } = this.unit,
      a = GHOST + (1 - GHOST) * this.whole,
      open = this.whole < 0.999;
    fadeTree(cover.shell, a);
    fadeTree(lid, a);
    inside.visible = open;
    fadeTree(outside.root, open ? 1 - this.whole : 0);
    this.loop.mesh.visible = this.whole < 0.6;
  }

  /** The coils and the compressor glow by their temperatures, in the overlay alone. */
  private glow(dt: number): void {
    const { round: c, state: s, unit } = this,
      { cold, warm, pump } = unit.skins,
      heat = (t: number | undefined): number | null =>
        this.overlay && s ? heatOf(t ?? s.roomC, s.roomC, HOT_C) : null;
    cold.thermal(heat(c?.coldC));
    warm.thermal(heat(c?.warmC));
    pump.thermal(heat(c?.temps[1]));
    for (const skin of [cold, warm, pump]) {
      skin.frame(dt);
    }
  }

  see({ cam, H, overlay, rackX }: View): void {
    const { state: s, round: cycle, dt } = this,
      [from, to] = overlay ? GOES.overlay : GOES.near;
    this.dt = 0;
    this.overlay = overlay;
    this.long = screenPx(cam.position.distanceTo(this.at), cam.fov, H) * COOLER.w;
    this.want = 1 - Math.min(1, Math.max(0, (this.long - from) / (to - from)));
    if (!s || !cycle) {
      return;
    }
    if (this.loop.mesh.visible) {
      this.loop.frame(cam, H, { cycle, lo: s.roomC, hi: HOT_C, flow: s.load > 0 ? 0.35 + 0.65 * s.load : 0, dt });
    }
    this.streams.see(cam, H, rackX);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.room.removeFromParent();
    this.unit.cover.panel.dispose();
    this.loop.dispose();
    this.streams.dispose();
    disposeTree(this.root);
  }
}
