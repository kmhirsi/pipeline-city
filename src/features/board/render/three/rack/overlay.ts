// What an overlay draws over an open server (docs/render/rack.md "The overlays"), with the PC's own primitives: the power and the data as its lines of light
// (`power/flows.ts`), the air as its ribbons (`air/ribbons.ts`), the parts' glow by their skins (`PartSkin`). The veil that darkens the room is the lens's own: it is
// one for the whole view, so a server does not draw it.
/* oxlint-disable import/max-dependencies, max-classes-per-file -- an overlay joins the lines, the air and the glow of one server */
import { Group, MeshStandardMaterial } from 'three';
import type * as threeTypes from 'three';
import { ownMaterials } from '@/core/render/three/artlod';
import { PartSkin } from '@/core/render/three/materials';
import { isMesh } from '@/core/render/three/nodes';
import { heatOf } from '@/core/render/three/thermal';
import { Ribbons } from '../air/ribbons';
import { PowerFlows } from '../power/flows';
import type * as netTypes from '../power/net';
import { ServerAir } from './airlanes';
import { mm } from './plan';
import type * as planTypes from './plan';
import { dataRuns, levelIn, powerRuns } from './runs';
import type * as runsTypes from './runs';
import { drawOf } from './state';
import type * as stateTypes from './state';

/** The hot end of the thermal scale (°C): the air's, and the parts'. */
const HOT = { air: 50, part: 90 } as const;
/** A part that works less than this rests (0 to 1). */
const IDLE = 0.02;
const NONE: ReadonlySet<string> = new Set();

/** A part that glows in an overlay: which kind it is, and its number. */
export interface Glows {
  kind: 'cpu' | 'memory' | 'card' | 'supply';
  k: number;
  root: threeTypes.Object3D;
  /** How bright it glows: a wide face takes less. */
  gain: number;
}

/** Lines of light on some runs. */
class Lines {
  readonly flows: PowerFlows;
  private readonly draw: netTypes.PowerDraw;

  constructor(private readonly runs: readonly runsTypes.Run[]) {
    const lines = runs.map((r): netTypes.PowerLine => ({
      id: r.id,
      cable: r.id,
      kind: 'trace',
      fade: 0,
      pts: r.pts,
      width: mm(r.thin ? 1.5 : 3),
      lift: mm(2),
      branch: r.thin,
      tone: r.tone,
      watts: () => 0,
      state: () => 'on',
    }));
    this.flows = new PowerFlows({
      lines,
      rings: [],
      nodes: [],
      seats: new Map(),
      wall: null,
      monitor: null,
      hub: null,
      psu: null,
    });
    this.draw = {
      level: new Float32Array(runs.length),
      state: new Uint8Array(runs.length),
      open: new Uint8Array(0),
      nodeLevel: new Float32Array(0),
      nodeState: new Uint8Array(0),
      tags: [],
      parts: new Map(),
      roles: new Map(),
      warn: new Set(),
      refW: 1,
    };
  }

  set(s: stateTypes.ServerState): void {
    for (const [i, r] of this.runs.entries()) {
      const load = r.load(s);
      this.draw.level[i] = load;
      this.draw.state[i] = load > 0 ? 1 : 0;
    }
    this.flows.set(this.draw, NONE);
  }
}

/** How long an overlay takes to come and go (s). */
const FADE = 0.35;

/** What a part's glow is in a state: its place on the thermal scale, or on the power scale with its role. */
function glowOf(skin: PartSkin, { kind, k }: Glows, s: stateTypes.ServerState): void {
  const one = { cpu: s.cpus[k], memory: s.memory[Math.floor(k / 4)], card: s.cards[k], supply: undefined }[kind],
    supply = kind === 'supply' ? s.supplies[k] : undefined,
    live = s.power === 'on';
  if (s.overlay === 'heat' || s.overlay === 'air') {
    const tempC = supply ? s.inletC + 6 + supply.watts * 0.05 : (one?.tempC ?? s.inletC);
    skin.thermal(heatOf(tempC, s.inletC, HOT.part));
  } else if (s.overlay === 'power') {
    const draw = drawOf(s),
      watts = {
        cpu: draw.cpu[k],
        memory: (draw.memory[Math.floor(k / 4)] ?? 0) / 4,
        card: draw.card[k],
        supply: supply?.watts,
      }[kind];
    skin.electric(levelIn(watts ?? 0), supply?.failed === true, supply ? 'hub' : 'use');
  } else if (s.overlay === 'activity' && !supply) {
    // (a part at rest keeps its own look: the lowest colour of the scale is a bright one)
    const work = live ? (one?.work ?? 0) : 0;
    skin.electric(work > IDLE ? work * 0.55 : null, false, 'hub');
  } else {
    skin.thermal(null);
  }
}

/** The overlays that are lines. */
const LIT = ['power', 'activity', 'net'] as const;

/** The overlays of one server. Made when the first is asked for over an open server. */
export class Overlay {
  /** In the server's frame. */
  readonly root = new Group();
  private skins: { skin: PartSkin; part: Glows }[] = [];
  private readonly lines: Record<(typeof LIT)[number], Lines>;
  private readonly light = { power: 0, activity: 0, net: 0, air: 0 };
  private readonly air: ServerAir;
  private readonly ribbons: Ribbons;
  private state: stateTypes.ServerState | null = null;
  private dt = 0;

  constructor(chassis: planTypes.Chassis, parts: readonly Glows[]) {
    this.root.name = 'server overlay';
    const data = dataRuns(chassis);
    this.lines = {
      power: new Lines(powerRuns(chassis)),
      activity: new Lines(data),
      // (the network's data: from the jacks and the cards)
      net: new Lines(data.filter((r) => r.id === 'riser' || r.id.startsWith('jack'))),
    };
    this.air = new ServerAir(chassis.d);
    this.ribbons = new Ribbons(this.air);
    this.root.add(...LIT.map((name) => this.lines[name].flows.mesh), this.ribbons.mesh);
    this.glow(parts);
  }

  /** These parts glow, the ones that do already as before. */
  glow(parts: readonly Glows[]): void {
    // (one that another took the place of is gone)
    this.skins = this.skins.filter(({ part }) => part.root.parent !== null);
    for (const part of parts) {
      this.add(part);
    }
  }

  /** A part glows from now on (a model that is built while the overlay shows, too). */
  add(part: Glows): void {
    if (this.skins.some((s) => s.part.root === part.root)) {
      return;
    }
    const mats = new Set<MeshStandardMaterial>();
    ownMaterials(part.root);
    part.root.traverse((o) => {
      for (const m of isMesh(o) ? [o.material].flat() : []) {
        if (m instanceof MeshStandardMaterial) {
          mats.add(m);
        }
      }
    });
    const skin = new PartSkin([...mats], part.gain);
    this.skins.push({ part, skin });
    if (this.state) {
      glowOf(skin, part, this.state);
    }
  }

  set(s: stateTypes.ServerState): void {
    this.state = s;
    for (const name of LIT) {
      this.lines[name].set(s);
    }
    for (const { skin, part } of this.skins) {
      glowOf(skin, part, s);
    }
  }

  /** `dt` seconds of the game go by. */
  frame(dt: number): void {
    const { state: s, light } = this;
    if (!s) {
      return;
    }
    this.dt += dt;
    for (const name of [...LIT, 'air'] as const) {
      const want = s.overlay === name ? 1 : 0;
      light[name] = Math.max(0, Math.min(1, light[name] + Math.sign(want - light[name]) * (dt / FADE)));
    }
    if (light.air > 0) {
      this.air.step(dt, s);
    }
    for (const { skin } of this.skins) {
      skin.frame(dt);
    }
  }

  /** What it draws for this camera; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    const { light, dt } = this,
      clock = performance.now() / 1000;
    this.dt = 0;
    for (const name of LIT) {
      const { flows } = this.lines[name];
      flows.mesh.visible = light[name] > 0;
      if (flows.mesh.visible) {
        flows.frame(cam, H, { dt, clock, light: light[name] });
      }
    }
    this.ribbons.mesh.visible = light.air > 0;
    if (light.air > 0) {
      this.ribbons.frame(cam, H, { lo: this.state?.inletC ?? 24, hi: HOT.air, strength: light.air });
    }
  }

  dispose(): void {
    for (const name of LIT) {
      this.lines[name].flows.dispose();
    }
    this.ribbons.dispose();
  }
}
