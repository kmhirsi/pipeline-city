// One card's light in its own copper (nictrace.ts): the packets on its lanes, drawn by the motherboard's own `TraceLight` as one mesh in the frame of the card's component side.
import type * as threeTypes from 'three';
import { BusFlow } from '../wiring/busflow';
import { busLight } from '../wiring/buslight';
import type { Lane } from '../wiring/types';
import { traceSight } from './chipsight3d';
import type * as viewTypes from './chipview3d';
import type { NicLanes } from './nicflow';
import { TraceLight } from './tracelight/tracelight';

/** Half the width of a lit run (units): the light stays inside the copper, as on the motherboard. */
const HALF = 1.8;

/** Where a card's copper is: the frame of its component side, its depth there, the zoom band its light fades in over (the network card's by default). */
export interface CopperAt {
  parent: threeTypes.Object3D;
  z: number;
  band?: readonly [number, number] | undefined;
}

/** The camera, the picture's pixel ratio, whether the glow on the mask is drawn (not at the lowest quality), and how lit the power rails are (`railLight`: 0 but in the power view). */
export interface LightEye extends viewTypes.Eye {
  dpr: number;
  halo: boolean;
  rail: number;
}

export class CardLight {
  readonly flow = new BusFlow();
  /** Whether the camera is near enough to see the copper lit (`frame`). */
  seen = false;
  /** How much the card draws, on the rails' scale (`railLevels`). */
  draw = 0;
  /** How bright the rails are now. */
  private glow = 0;
  private readonly rails: readonly Lane[];
  private readonly light: TraceLight;

  constructor(
    lanes: NicLanes,
    private readonly at: CopperAt,
  ) {
    this.rails = lanes.rails.map((r) => r.lane);
    this.light = new TraceLight({
      lanes: [...[...lanes.media, ...lanes.host].map((lane) => ({ lane, half: HALF, pair: 0 })), ...lanes.rails],
      power: new Set(this.rails),
      powerColor: busLight('vcore'),
    });
    const { mesh } = this.light;
    mesh.position.z = at.z;
    mesh.visible = false;
    at.parent.add(mesh);
  }

  /** The rails at `glow`: nothing is sent while it stands, so dark rails cost nothing. */
  private power(glow: number): void {
    if (glow === this.glow) {
      return;
    }
    this.glow = glow;
    for (const lane of this.rails) {
      this.light.setPower(lane, glow);
    }
  }

  /** Per frame, at the packets' clock `now` (ms): the old packets go; the mesh shows only while a packet runs or the rails are lit, and the copper is seen. */
  frame(now: number, eye: LightEye): void {
    const { flow, light, at } = this,
      alpha = traceSight(eye, at);
    flow.step(now);
    this.seen = alpha > 0.01;
    this.power(this.draw * eye.rail);
    light.mesh.visible = this.seen && (flow.busy || this.glow > 0);
    if (light.mesh.visible) {
      light.frame(flow, now, { cam: eye.cam, pxH: eye.H * eye.dpr, halo: eye.halo });
      light.u.uGain.value = alpha;
    }
  }

  dispose(): void {
    this.light.dispose();
    this.flow.g.destroy({ children: true });
  }
}
