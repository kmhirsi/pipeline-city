// The overlays of the rack's gear (docs/render/rack.md "The overlays"): one at a time, over the inside of the switch or of the battery supply.
import type * as threeTypes from 'three';
import type { RackBattery } from './battery';
import { PowerView } from './powerview';
import type { GearState } from './state';
import type { RackSwitch } from './switch';
import { SwitchView } from './switchview';

export type OverlayName = 'switch' | 'battery';
/** Where the picture is taken from: the camera, the view's height in pixels. */
export interface Eye {
  cam: threeTypes.PerspectiveCamera;
  H: number;
}

export class GearOverlays {
  private on: OverlayName | null = null;
  private frames: SwitchView | null = null;
  private power: PowerView | null = null;

  constructor(private readonly of: { switch: RackSwitch | null; battery: RackBattery | null }) {}

  /** The overlay `name`, or none. The device has its lid off: the owner poses it. */
  open(name: OverlayName | null): void {
    const { switch: sw, battery } = this.of;
    this.on = name;
    if (name === 'switch' && sw && !this.frames) {
      this.frames = new SwitchView();
      sw.root.add(this.frames.root);
    }
    if (name === 'battery' && battery && !this.power) {
      this.power = new PowerView();
      battery.root.add(this.power.flows.mesh);
    }
    if (this.frames) {
      this.frames.root.visible = name === 'switch';
    }
    if (this.power) {
      this.power.flows.mesh.visible = name === 'battery';
    }
    sw?.bare(name === 'switch');
  }

  /** `dt` seconds go by at the time `t`. */
  step({ dt, t }: { dt: number; t: number }, state: GearState, eye: Eye): void {
    if (this.on === 'switch') {
      this.frames?.show(state.switch);
      this.frames?.step(dt, eye);
    } else if (this.on === 'battery') {
      this.power?.show(state.battery);
      this.power?.step({ dt, clock: t }, eye);
    }
  }

  dispose(): void {
    this.frames?.dispose();
    this.power?.dispose();
  }
}
