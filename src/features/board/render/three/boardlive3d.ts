/* oxlint-disable import/max-dependencies -- it joins the 2D live layer, its parts' art and the 3D scene */
// The board's live layer in 3D. The `Live` of core/render/live runs unchanged, fed the same snapshot: it says which bus talks, when, and what the power
// runs carry. `BoardLight` (tracelight/) draws that in the copper itself. A dead board's scorch and cracks are still `Live`'s own flat drawing,
// drawn by the offscreen Pixi renderer onto a plane that lies on the board (just over its face, under every raised part), cropped to what the camera sees.
// What 3D shows another way, or not at all, is left out: the dies (`Chips3D`), the parts' glows, the lamps, the RAM map, the cards and the wall cords.
// It is cheap by design (docs/render/live.md "Performance"): `Live` runs at most every 33 ms (the packets move on every frame by themselves, in the shader),
// a running board draws no plane, and the byte-by-byte RAM diff is skipped.
// Two things the 2D board did for `Live` are done here (docs/render/live.md "Activity"): it runs on the world's clock, the one the dies replay on (a
// pause stops it, the fast speeds do not blur it, a close zoom slows it), and the CPU's replay (`DieTraffic`) tells it what the core reaches for and
// which interrupts it takes, so the sticks, the drives and the cards answer on their own lanes while the machine runs, not only while it boots.
import { Mesh, MeshBasicMaterial, AdditiveBlending, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';
import type { Snapshot } from '@/worker/protocol';
import { builtinTheme } from '@/core/render/theme';
import { Live } from '@/core/render/live';
import { DECODE_SRGB, rawSrgb } from '@/core/render/three/artlod';
import { seeThrough } from '@/core/render/three/pick';
import { BOARD_Z } from '@/features/room/render/three/roomplan';
import { getSpec } from '@/features/board/sim/specs';
import type { CableKind } from '../wiring/types';
import { planOf } from '@/features/cpu/render/die/dieart';
import { DieTraffic } from '@/features/cpu/render/die/dietraffic';
import { driveKindOf } from '@/features/storage/render/drives';
import { ScreenFeed } from '@/features/room/render/desk/screen/feed';
import type { ScreenImage } from '@/features/room/render/desk/screen/types';
import { BD, LAYOUT_CASE, LAYOUT_TIER } from '../layout/layout';
import { busesNow } from '../wiring/buses';
import { bakeRenderer, drawLive } from './bake';
import { LIVE_LEVELS, liveCrop, livePx, viewOn } from './chips3d';
import { BoardLight } from './tracelight/boardlight';
import { machineLive } from '@/core/render/fanmotor';

/** The leads the live layer lights. */
const LIVE_CABLES: readonly CableKind[] = ['atx', 'cpu', 'pcie', 'pcie2', 'pcie3', 'pcie4', 'video'];
/** What a scene is built from: it is built again when this changes. */
const sceneKeyOf = (s: Snapshot): string =>
  `${LAYOUT_TIER}|${LAYOUT_CASE}|${s.devices.map((d) => `${d.spec}@${d.slot}`).join(',')}|${s.cables.map((c) => Number(c.connected)).join('')}`;
/** The plane's depth: over the board's face, under the raised parts. */
const Z = BOARD_Z + 3;
/** The widest the dead board's plane is drawn (pixels). */
const PLANE_SIDE = 1024;
/** The least gap between two frames of `Live` (ms): it only decides what is sent; the light moves on every frame drawn. */
const LIVE_MS = 33;
const idx = (slot: string) => Number(/\d+$/u.exec(slot)?.[0] ?? 0);
/** A drive that `Live` draws no art for (the 3D drives have their own look): it still lights its lanes. */
const NO_BODY = { x: 0, y: 0, w: 0, h: 0 };

/** One frame of the board's layer: `gdt` the world's step (s), `H` the view's height, `on` false while there is no machine. */
export interface BoardFrame {
  cam: threeTypes.PerspectiveCamera;
  H: number;
  s: Snapshot | null;
  gdt: number;
  paused: boolean;
  dpr: number;
  on: boolean;
}

export class BoardLive3D {
  private readonly T = builtinTheme();
  private live: Live | null = null;
  /** The board's clock (ms): the world's pace summed up (`frame`'s `gdt`), the clock the dies replay on, not the room's day. */
  private t = 0;
  /** What the CPU reaches for, replayed with nothing drawn: each reach lights the lanes of the stick or the device that answers (`Live.touchRam`). */
  private readonly traffic = new DieTraffic();
  private cpuKey = '';
  private readonly mat = new MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly mesh = seeThrough(new Mesh(new PlaneGeometry(1, 1), this.mat));
  private canvas: HTMLCanvasElement | null = null;
  private tex: threeTypes.CanvasTexture | null = null;
  private size = '';
  private sceneKey = '';
  /** When `Live` last ran its frame and the time it is owed (s): at most every `LIVE_MS` or `level.ms` (see `advance`). */
  private liveAt = -Infinity;
  private owed = 0;
  /** `Live` has run since the dead board's plane was last drawn: a new picture is due. */
  private fresh = true;
  private lastSnap: Snapshot | null = null;
  /** The packets and the power, in the copper. */
  private readonly light: BoardLight;
  /** How often and how finely the layer draws: an entry of `LIVE_LEVELS` (the graphics settings; the game's and Build my PC's stages set it). */
  level: { ms: number; px: number; screen: number } = LIVE_LEVELS[2];

  constructor(scene: threeTypes.Scene) {
    this.light = new BoardLight(scene, Z);
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    // (the 2D board's `die.onMemory` and `die.onInterrupt`)
    this.traffic.onMemory = (e) => this.live?.touchRam(e.kind, e.addr, e.core);
    this.traffic.onInterrupt = (line) => this.live?.touchIrq(line);
  }

  /** The scene Live draws for: rebuilt when the tier, the case or the installed parts change. */
  private build(s: Snapshot): void {
    const r = bakeRenderer();
    if (!r) {
      return;
    }
    this.live ??= new Live(r);
    const dimms = s.devices.filter((d) => d.kind === 'ram').map((d) => idx(d.slot));
    // (a drive with no art: `Live` reads its busy flag and its byte counters from every snapshot, and lights its lanes while it moves data)
    const drives = (s.storage ?? []).map((d) => ({
      slot: d.slot,
      deviceId: d.deviceId,
      kind: driveKindOf(getSpec(d.spec)?.visual ?? ''),
      body: NO_BODY,
      g: null,
      lane: null,
    }));
    const buses = busesNow();
    this.light.setBuses(buses);
    this.live.setScene({
      T: this.T,
      targets: [],
      buses,
      cables: [],
      fans: [],
      dramChips: [],
      dimms,
      flags: {
        psu: s.devices.some((d) => d.kind === 'psu'),
        display: s.devices.some((d) => d.kind === 'display'),
      },
      drives,
    });
    const plugged = new Set<string>(s.cables.filter((c) => c.connected).map((c) => c.id));
    this.live.setConnected(new Set(LIVE_CABLES.filter((k) => plugged.has(k))));
    this.sceneKey = sceneKeyOf(s);
    // the CPU's replay follows the CPU: a new one, a new plan (the cycles it was playing are the old one's)
    const cpu = s.devices.find((d) => d.kind === 'cpu'),
      spec = cpu ? getSpec(cpu.spec) : undefined,
      cpuSpec = spec?.kind === 'cpu' ? spec : null,
      key = cpu && cpuSpec ? cpu.spec : '';
    if (key !== this.cpuKey) {
      this.cpuKey = key;
      this.traffic.setPlan(cpuSpec ? planOf(cpuSpec) : null);
    }
    // (a new scene and a new replay start from the snapshot as it stands: a paused game sends no other)
    this.lastSnap = null;
  }

  /**
   * Per frame (after the camera): advance the board's animation and draw it over the part of the board in view. `gdt` is the world's step (s: the
   * game's pace as the dies replay it, 0 while paused), which the board's clock sums up.
   */
  frame({ cam, H, s, gdt, paused, dpr, on }: BoardFrame): void {
    this.drawScreen(s);
    const eye = { cam, pxH: H * dpr, halo: this.level.px > LIVE_LEVELS[0].px || this.level.ms <= LIVE_MS };
    this.mesh.visible = false;
    if (!s) {
      this.light.hide();
      return;
    }
    if (!on) {
      // (Build my PC, switched off: the copper goes dark)
      this.light.frame(this.live, { t: this.t, on: false, now: performance.now() }, eye);
      return;
    }
    if (!this.live || this.sceneKey !== sceneKeyOf(s)) {
      this.build(s);
    }
    const { live } = this;
    if (!live) {
      return;
    }
    this.t += gdt * 1000;
    this.owed += gdt;
    cam.updateMatrixWorld();
    // (a view corner that looks past the board's plane, a steep side view on a wide screen, has no rect: the plane is still in view at the centre, so all of the face is drawn)
    const v = viewOn(cam, H, { z: Z }),
      view = v.zoom > 0 ? (v.rect ?? BD) : null,
      crop = view ? liveCrop(BD, view, 0.05) : null;
    live.setZoom(v.zoom);
    if (view) {
      live.setView(view);
    }
    live.setInterior(Boolean(crop));
    this.advance(live, s, paused);
    this.light.frame(live, { t: this.t, on: machineLive(s), now: performance.now() }, eye);
    // (only a dead board has something on the plane)
    if (!crop || !s.board?.burnt) {
      return;
    }
    if (this.fresh) {
      this.drawPlane(live, crop, v.zoom * dpr);
    } else {
      this.mesh.visible = true;
    }
  }

  /** Feed `Live` and the replay a new snapshot, and run their frames. */
  private advance(live: Live, s: Snapshot, paused: boolean): void {
    if (this.lastSnap !== s) {
      live.update(s, this.t);
      live.setPlugged(Boolean(s.plugged));
      this.traffic.update(s);
      this.lastSnap = s;
    }
    this.traffic.frame(this.t, paused);
    // (at most once per `level.ms`: it only sends messages and eases numbers)
    const now = performance.now();
    if (now - this.liveAt >= Math.max(LIVE_MS, this.level.ms)) {
      this.liveAt = now;
      live.frame(this.owed, this.t, paused);
      this.owed = 0;
      this.fresh = true;
    }
  }

  /** Draw `Live`'s flat picture (a dead board's scorch) over `crop` of the board, seen at `zoom` device pixels per unit, onto the plane. */
  private drawPlane(live: Live, crop: NonNullable<ReturnType<typeof liveCrop>>, zoom: number): void {
    this.canvas ??= document.createElement('canvas');
    const { canvas } = this;
    const px = livePx(crop, zoom, { max: this.level.px, side: PLANE_SIDE });
    const got = drawLive(live.root, { frame: crop, px }, canvas);
    if (!got) {
      this.mesh.visible = false;
      return;
    }
    this.fresh = false;
    const size = `${canvas.width}x${canvas.height}`;
    if (!this.tex || this.size !== size) {
      this.tex?.dispose();
      this.tex = rawSrgb(canvas);
      this.mat.map = this.tex;
      this.mat.defines = { ...DECODE_SRGB };
      this.mat.needsUpdate = true;
      this.size = size;
    }
    this.tex.repeat.set(got.w / canvas.width, got.h / canvas.height);
    this.tex.offset.set(0, 1 - got.h / canvas.height);
    this.tex.needsUpdate = true;
    this.mesh.position.set(crop.x + crop.w / 2, -(crop.y + crop.h / 2), Z);
    this.mesh.scale.set(crop.w, crop.h, 1);
    this.mesh.visible = true;
  }

  /** The monitor's screen (`ScreenFeed`: drawn again only when what it says changed), or null without a monitor. */
  screen: ScreenImage | null = null;
  private readonly feed = new ScreenFeed();

  private drawScreen(s: Snapshot | null): void {
    if (s) {
      this.screen = this.feed.frame(s, this.level.screen, performance.now());
    } else if (this.screen) {
      this.screen = null;
      this.feed.clear();
    }
  }

  dispose(): void {
    this.light.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.tex?.dispose();
    this.mat.dispose();
    // (Build my PC makes one per open: what Pixi kept for the layer goes with it)
    try {
      this.live?.root.destroy({ children: true });
      this.live?.ext.destroy({ children: true });
    } catch {
      /* already freed */
    }
    this.live = null;
    this.screen = null;
    this.canvas = null;
  }
}
