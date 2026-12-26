// The monitor on the desk (`props3d.ts`, its body in `propMonitorParts.ts`): part of the room, always there and always on. Its picture is the live
// screen's canvas (`desk/screen/painter.ts`), or a plain one with no machine to draw it.
import { Color, Group } from 'three';
import type * as threeTypes from 'three';
import { rawSrgb } from '@/core/render/three/artlod';
import { anisotropy } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tag } from '@/core/render/three/pick';
import { biasLight, wholeMonitor } from './propMonitorParts';
import type * as partsTypes from './propMonitorParts';
import { pictureMaterial } from './propPicture';
import { PlainScreen } from './propScreen';
import type * as screenTypes from './propScreen';

/** A picture for the glass: `w` x `h` is the drawn part of `canvas`, `rev` counts its drawings. */
export interface MonitorImage {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  rev?: number;
}

export class Monitor {
  readonly root = tag(new Group(), 'monitor');
  private readonly plain = new PlainScreen();
  private readonly faceMat = pictureMaterial(null);
  /** The one picture texture: the live screen's, or the plain one's. */
  private liveTex: threeTypes.Texture | null = null;
  private liveRev: number | undefined;
  private liveSize = '';
  /** The live screen has the glass. */
  private live = false;
  private readonly led = mat(0x13_15_18, { emissive: new Color(0x3b_e3_ff), emissiveIntensity: 1.4 });
  /**
   * The bias light: a cyan strip round the back's edge (`NEON_WASH`), as one area light the back's size facing the wall (its east end over the
   * column); the room sets its level. The room holds it, not this root.
   */
  readonly bias: threeTypes.RectAreaLight;

  constructor(m: geometryTypes.RectLike, screen: geometryTypes.RectLike, mount: partsTypes.MonitorMount) {
    this.root.add(wholeMonitor([m, screen], mount, { lit: this.led, picture: this.faceMat }));
    this.bias = biasLight(m, mount.z0);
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

  /** The screen each frame: the plain picture, while no live one has the glass. */
  set(s: screenTypes.Screen): void {
    const img = this.live ? null : this.plain.image(s);
    if (img) {
      this.present(img);
    }
  }
}
