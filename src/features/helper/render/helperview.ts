// The helper slot's module, alive (HELPER.md "What you see"), over the 3D module's chips: each die fades in as the camera comes near, the still floorplan with the
// module's real state on it, and packets run on the module's own copper. An access or an operation replays in slow motion (replay.ts).

import { Container } from 'pixi.js';
import * as lodMod from '@/core/render/lod/lod';
import type { Theme } from '@/core/render/theme';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import type { HelperView as HelperSnap } from '../sim/view';
import { CacheModule } from './cachemodule';
import { FpuModule } from './fpumodule';
import { helperGeo, helperKind } from './helpergeo';
import type { Module } from './moduleview';

export interface HelperScene {
  slot: string;
  visual: string;
  rect: Rect;
}

/** The names come in with the board's own text bands. */
const TEXT = lodMod.onBand(lodMod.DEVICE_LOD.helper.text);

export class HelperView {
  readonly root = new Container();
  private modules: { rect: Rect; root: Container; m: Module }[] = [];
  private zoom = 1;
  private now = 0;
  private wall = 0;

  setScene(T: Theme, scene: readonly HelperScene[]): void {
    for (const c of this.root.removeChildren()) {
      c.destroy({ children: true });
    }
    this.modules = scene.map(({ visual, rect }) => {
      const geo = helperGeo(helperKind(visual), rect),
        m = geo.kind === 'fpu' ? new FpuModule(T, geo) : new CacheModule(T, geo);
      this.root.addChild(m.root);
      return { rect, root: m.root, m };
    });
  }

  setZoom(z: number): void {
    this.zoom = z;
  }

  update(s: HelperSnap | null | undefined): void {
    for (const { m } of this.modules) {
      m.feed(s ?? null);
    }
  }

  /** Per frame: `dt` game seconds (a paused game's replay runs on the wall clock). `view`: a module out of view rests. */
  frame(dt: number, { paused, lod }: { paused: boolean; lod: lodMod.CardLod }): void {
    const wall = performance.now(),
      step = paused ? Math.min(100, wall - this.wall) : dt * 1000;
    this.wall = wall;
    this.now += step;
    for (const x of this.modules) {
      const place = lodMod.deviceLod(x.rect, lod.view, { near: true }),
        z = lodMod.seenZoom(this.zoom, place.focus),
        fade = lodMod.dieShow(z, x.m.side);
      x.m.advance(step);
      x.root.visible = place.onScreen && fade > lodMod.SHOWN;
      if (x.root.visible) {
        x.root.alpha = fade;
        x.m.frame(this.now, lodMod.bandAlpha(z, TEXT));
      }
    }
  }
}
