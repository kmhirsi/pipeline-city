// The switch's overlay (docs/render/rack.md "The overlays"): the plan of its chip where the finned block stood, a thread of light for each link that is up (the network
// overlay's own lines), and the frames that run on them, wait in the queues and cross the chip.
import { BoxGeometry, Color, Group, InstancedMesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { NetFlows } from '@/features/network/render/lens/flows';
import { FrameTraffic, QUEUE_SLOTS, flowsOf } from './frames';
import { LitPanel, word } from './panel';
import { mm } from './parts';
import type { SwitchState } from './state';
import { COPPER_PORTS, PORTS } from './switchface';
import { STAGES, onDeck } from './switchinside';
import { BANDS, PLAN, along, laneX, portWay, shareOf, slotY, wayOf } from './switchroute';

/** The most frames that are drawn. */
const MOST = 160,
  /** How bright a frame is (over 1 it blooms). */
  LIT = 1.5;
/** The frames' colours: what goes out of the rack, and what comes in (the network overlay's two). */
const OUTWARD = 0xbd_99_ff,
  INWARD = 0x38_cc_ff;

const [AT, TO, NEAR, TONE, BEAD] = [new Vector3(), new Vector3(), new Vector3(), new Color(), new Object3D()];

type Ink = CanvasRenderingContext2D;
type Flat = readonly [number, number];

/** The plan's paint: the ports' cells, a lane of queue places for each, the crossbar's grid, the tables. */
function paint(c: Ink): void {
  const { w, d, pitch } = PLAN,
    line = ([x, y]: Flat, [dx, dy]: Flat, color: string): void => {
      c.fillStyle = color;
      c.fillRect(x, y, dx, dy);
    };
  c.strokeStyle = '#2a7f96';
  c.lineWidth = 0.35;
  c.strokeRect(0.6, 0.6, w - 1.2, d - 1.2);
  const [t0, t1] = BANDS.tables,
    [x0, x1] = BANDS.cross;
  for (const [a, b, name] of [
    [2.2, 31, 'ADDRESS TABLE'],
    [35, 63.8, 'SCHEDULER'],
  ] as const) {
    line([a, t0], [b - a, t1 - t0], '#0b2c3a');
    c.strokeRect(a, t0, b - a, t1 - t0);
    word(c, name, { x: (a + b) / 2, y: (t0 + t1) / 2, size: 2.6, color: '#9fd8e8', align: 'center' });
  }
  for (let p = 0; p < PORTS; p++) {
    const x = laneX(p),
      fast = p >= COPPER_PORTS;
    line([x - 0.05, x0], [0.1, BANDS.ports[1] - x0], '#17506180');
    line([2.2, x1 - 1.55 - ((x1 - x0 - 3) * p) / (PORTS - 1)], [w - 4.4, 0.1], '#175061a0');
    for (let k = 0; k < QUEUE_SLOTS; k++) {
      line([x - 1, slotY(k) - 1.45], [0.95, 2.9], '#0d3342');
    }
    line(
      [x - pitch / 2 + 0.2, BANDS.ports[0]],
      [pitch - 0.4, BANDS.ports[1] - BANDS.ports[0]],
      fast ? '#5b4a8a' : '#1f6678',
    );
  }
  // (the words stand on the lanes, small and dim: the light is what is read)
  for (const [text, y] of [
    ['CROSSBAR', (x0 + x1) / 2],
    ['PACKET MEMORY', (BANDS.memory[0] + BANDS.memory[1]) / 2],
  ] as const) {
    word(c, text, { x: w / 2, y, size: 3.4, color: '#cfeef855', align: 'center' });
  }
}

export class SwitchView {
  /** In the switch's own frame. */
  readonly root = new Group();
  private traffic = new FrameTraffic([]);
  private flows: NetFlows | null = null;
  private readonly plan = new LitPanel({ x: 0, y: 0, z: 0, w: PLAN.w, h: PLAN.d, px: 16 });
  private readonly beads: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private said = '';

  constructor(private readonly uplink: number = COPPER_PORTS) {
    const { chip } = STAGES,
      at = onDeck(chip.x, chip.y, PLAN.up);
    this.root.name = 'switch overlay';
    this.plan.say('plan', paint);
    this.plan.mesh.rotation.x = -Math.PI / 2;
    this.plan.mesh.position.set(mm(at.x), mm(at.y), mm(at.z));
    this.beads = new InstancedMesh(
      new BoxGeometry(mm(1.15), mm(0.8), mm(2.8)),
      new MeshBasicMaterial({ toneMapped: false }),
      MOST,
    );
    this.beads.name = 'frames';
    this.beads.frustumCulled = false;
    this.beads.renderOrder = 1003;
    // (the instances' colours are made here, before the first draw)
    this.beads.setColorAt(0, new Color(1, 1, 1));
    this.beads.count = 0;
    this.root.add(this.plan.mesh, this.beads);
  }

  /** The links and the traffic now. */
  show({ on, ports }: SwitchState): void {
    const key = on ? ports.map((p) => (p.up ? p.busy.toFixed(2) : '-')).join(' ') : '';
    if (key === this.said) {
      return;
    }
    this.said = key;
    const up = on ? ports.flatMap((p, k) => (p.up ? [k] : [])) : [],
      lines = up.map((p) => {
        // (along a line runs what comes into the rack: from the uplink to the chip, and from the chip to the other ports)
        const way = portWay(p, 0),
          pts = (p === this.uplink ? way : way.toReversed()).map(([x, y, z]): [number, number, number] => [
            mm(x),
            mm(y),
            mm(z),
          ]);
        return { id: 'lan' as const, pts, width: mm(1.1), lift: mm(4) };
      }),
      busy = new Float32Array(up.map((p) => ports[p]?.busy ?? 0));
    this.flows?.dispose();
    this.flows = new NetFlows({ lines });
    this.flows.set({ down: busy, up: busy, state: new Uint8Array(up.length).fill(1), tags: [], limit: null });
    this.root.add(this.flows.mesh);
    this.traffic = new FrameTraffic(on ? flowsOf(ports, this.uplink) : []);
  }

  /** `dt` seconds go by; `cam`, `H`: the view and its height in pixels, for the lines' width. */
  step(dt: number, { cam, H }: { cam: threeTypes.PerspectiveCamera; H: number }): void {
    this.flows?.frame({ cam, pxHeight: H, dt, clock: 0 });
    this.traffic.step(dt);
    const { frames } = this.traffic;
    this.beads.count = Math.min(MOST, frames.length);
    for (const [k, f] of frames.slice(0, MOST).entries()) {
      const way = wayOf(f),
        u = shareOf(f);
      AT.set(...along(way, u));
      TO.set(...along(way, u < 0.99 ? u + 0.01 : u));
      if (u >= 0.99) {
        TO.copy(AT)
          .multiplyScalar(2)
          .sub(NEAR.set(...along(way, u - 0.01)));
      }
      BEAD.position.copy(AT).multiplyScalar(mm(1));
      BEAD.lookAt(TO.multiplyScalar(mm(1)));
      BEAD.updateMatrix();
      this.beads.setMatrixAt(k, BEAD.matrix);
      this.beads.setColorAt(k, TONE.set(f.to === this.uplink ? OUTWARD : INWARD).multiplyScalar(LIT));
    }
    this.beads.instanceMatrix.needsUpdate = true;
    if (this.beads.instanceColor) {
      this.beads.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.flows?.dispose();
    this.plan.dispose();
    this.beads.geometry.dispose();
    this.beads.material.dispose();
    this.beads.dispose();
  }
}
