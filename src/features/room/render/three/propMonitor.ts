// The monitor on the desk (`props3d.ts`). There are two, the text one and the graphics one (`propMonitorParts.ts`), both built with the room; the
// one the machine has shows. Its picture is the live screen's canvas (`desk/screen/painter.ts`), or a plain one with no machine to draw it.
import { Color, Group } from 'three';
import type * as threeTypes from 'three';
import { rawSrgb } from '@/core/render/three/artlod';
import { anisotropy } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tag } from '@/core/render/three/pick';
import type { MonitorKind } from '../desk/screen/types';
import { biasLight, graphicsMonitor, textMonitor } from './propMonitorParts';
import type * as partsTypes from './propMonitorParts';
import { pictureMaterial } from './propPicture';
import { PlainScreen } from './propScreen';
import type * as screenTypes from './propScreen';

/** A picture for the glass: `w` x `h` is the drawn part of `canvas`, `rev` counts its drawings, `kind` says which monitor it is for. */
export interface MonitorImage {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  rev?: number;
  kind?: MonitorKind;
}

export class Monitor {
  readonly root = tag(new Group(), 'monitor');
  /** The two monitors' groups (one alone in a showcase). */
  private readonly models: Partial<Record<MonitorKind, threeTypes.Group>> = {};
  private kind: MonitorKind = 'graphics';
  private readonly plain = new PlainScreen();
  private readonly faceMat = pictureMaterial(null);
  /** The one picture texture: the live screen's, or the plain one's. */
  private liveTex: threeTypes.Texture | null = null;
  private liveRev: number | undefined;
  private liveSize = '';
  /** The live screen has the glass. */
  private live = false;
  private readonly led = mat(0x13_15_18, { emissive: new Color(0x3b_e3_ff), emissiveIntensity: 0 });
  /**
   * The bias light: a cyan strip round the back's edge (`NEON_WASH`), as one area light the back's size facing the wall (its east end over the
   * column); the room sets its level while the screen is on. The room holds it, not this root: hidden with an absent monitor, it would change
   * the count of lights, and with it every lit program (`docs/render/load.md`).
   */
  readonly bias: threeTypes.RectAreaLight;

  constructor(m: geometryTypes.RectLike, screen: geometryTypes.RectLike, mount: partsTypes.MonitorMount) {
    const look = { lit: this.led, picture: this.faceMat },
      { only } = mount;
    if (only !== 'text') {
      this.models.graphics = graphicsMonitor([m, screen], mount, look);
    }
    if (only !== 'graphics') {
      this.models.text = textMonitor(m, mount, look);
    }
    this.root.add(...Object.values(this.models));
    this.bias = biasLight(m, mount.z0);
    this.show(only ?? 'graphics');
  }

  /** Shows the text monitor or the graphics one. */
  private show(kind: MonitorKind): void {
    this.kind = kind;
    for (const k of ['text', 'graphics'] as const) {
      const g = this.models[k];
      if (g) {
        g.visible = k === kind;
      }
    }
  }

  /**
   * The machine's own screen (`BoardLive3D.screen`: the text, the OS's desk, what a GPU draws, the boot and no-signal screens) in place of the
   * plain picture; null brings that back at the next `set`.
   */
  useLive(img: MonitorImage | null): void {
    this.live = img !== null;
    if (!img) {
      this.liveRev = undefined;
      return;
    } // (off: the next show uploads again)
    this.present(img);
  }

  /** Puts a picture on the glass. A new texture uploads by itself; an old one only when its canvas was drawn again (`rev`) or its size changed. */
  private present(img: MonitorImage): void {
    if (img.kind !== undefined && img.kind !== this.kind) {
      this.show(img.kind);
    }
    if (!this.liveTex || this.liveTex.image !== img.canvas) {
      this.liveTex?.dispose();
      this.liveTex = rawSrgb(img.canvas);
      this.liveTex.anisotropy = anisotropy();
      this.liveRev = img.rev;
      this.liveSize = '';
    }
    this.liveTex.repeat.set(img.w / img.canvas.width, img.h / img.canvas.height);
    this.liveTex.offset.set(0, 1 - img.h / img.canvas.height);
    const size = `${img.w}x${img.h}`;
    if (img.rev === undefined || img.rev !== this.liveRev || size !== this.liveSize) {
      this.liveTex.needsUpdate = true;
      this.liveRev = img.rev;
      this.liveSize = size;
    }
    if (this.faceMat.map !== this.liveTex) {
      this.faceMat.map = this.liveTex;
      this.faceMat.needsUpdate = true;
    }
  }

  /** The monitor's state each frame: there or not, its light (`light`: 0 to 1, on its way up or down), and the plain picture while no live one has the glass. */
  set(s: screenTypes.Screen, light = s.powered ? 1 : 0): void {
    this.root.visible = s.installed;
    this.led.emissiveIntensity = 0.1 + 1.3 * light;
    const img = this.live || !s.installed ? null : this.plain.image(s, this.kind);
    if (img) {
      this.present(img);
    }
  }
}
