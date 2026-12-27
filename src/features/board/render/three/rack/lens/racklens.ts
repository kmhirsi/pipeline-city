/* oxlint-disable import/max-dependencies -- the overlay of a rack joins the lines, the plates, the air and the words */
// The overlays of a rack, with the PC's own light (docs/render/rack.md "The overlays"): the leads of the power or of the network as its lines, a plate on each device
// by what it does, the air at the servers' two ends as its ribbons, and the words. An open server draws its inside itself (`../overlay.ts`). In the rack's frame:
// the owner adds `root` to the rack. The veil that darkens the room is the lens's own (`lens3d.ts`).
import { Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import type * as airtagTypes from '../../air/tagTypes';
import type * as nearTypes from '../near';
import { mm } from '../plan';
import type * as rackTypes from '../rack';
import type * as serverTypes from '../server';
import { Light } from './light';
import { hangOf, partAt } from './marks';
import type * as marksTypes from './marks';
import { wiringOf } from './wires';
import { partWords, totalOf, wordsOf } from './words';
import type * as wordsTypes from './words';

type Mode = wordsTypes.LensMode;
/** How near the eye is: one word for the rack, one for each device (but the server `hide`), or one for each part of the open server `k`. */
export type Level = { see: 'rack' } | { see: 'devices'; hide: number } | { see: 'parts'; k: number };

const AT = new Vector3(),
  EYE = new Vector3();

export class RackLens {
  readonly root = new Group();
  private light: Light | null = null;
  /** What the light was built for, and what it would be built for in the last picture. */
  private key = '';
  private last = '';
  private now: wordsTypes.RackNow | null = null;

  constructor(private readonly rack: rackTypes.Rack) {}

  /** The overlay `mode` with what the game says now; null: none shows. */
  show(mode: Mode | null, now: wordsTypes.RackNow | null): void {
    const { rack } = this,
      wiring = wiringOf(rack.gear);
    if (mode === null || now === null || !wiring) {
      this.light?.dispose();
      this.light = null;
      this.key = '';
      return;
    }
    const shut = now.servers.flatMap((s, k) => (rack.servers[k]?.at.slide === 0 ? [{ k, unit: s.unit }] : [])),
      key = `${mode} ${wiring.rev} ${shut.map((s) => s.unit).join(' ')}`,
      // (leads that still swing are lit again once they rest)
      rests = key === this.last;
    this.last = key;
    if (!this.light || this.light.mode !== mode || (rests && key !== this.key)) {
      this.key = key;
      this.light?.dispose();
      this.light = new Light(mode, wiring, shut);
      this.root.add(this.light.root);
    } else if (now === this.now) {
      return;
    }
    this.now = now;
    this.light.set(now);
  }

  frame(view: nearTypes.View, dt: number): void {
    this.light?.frame(view, dt);
  }

  /** The words for this eye, at their places in the world. */
  words(cam: threeTypes.PerspectiveCamera, level: Level): airtagTypes.AirTag[] {
    const { light, now, rack } = this,
      plan = rack.gear?.plan;
    if (!light || !now || !plan) {
      return [];
    }
    const { root } = rack,
      put = (w: wordsTypes.Word): airtagTypes.AirTag[] => {
        const hang = hangOf(plan, w.at);
        return hang ? [{ ...w, id: `${root.uuid} ${w.at}`, ...this.pin(hang, cam) }] : [];
      };
    if (level.see === 'rack') {
      return [totalOf(light.mode, now) ?? []].flat().flatMap((x) => put(x));
    } else if (level.see === 'devices') {
      const hidden = now.servers[level.hide]?.unit;
      return wordsOf(light.mode, now)
        .filter((w) => w.at !== hidden)
        .flatMap((w) => put(w));
    }
    const server = rack.servers[level.k],
      own = now.servers[level.k];
    return server && own ? partWords(light.mode, own.state).map((w) => this.pinPart(server, w)) : [];
  }

  /** The word of a part over its place in the open server. */
  private pinPart(server: serverTypes.Server, w: wordsTypes.PartWord): airtagTypes.AirTag {
    const [x, y, z] = partAt(w.at, server.plan);
    server.root.localToWorld(AT.set(mm(x), mm(y), mm(z)));
    return { ...w, id: `${this.rack.root.uuid} ${w.at}`, at: [AT.x, AT.y, AT.z], anchor: 'c' };
  }

  /** The end of a device that looks to the eye, on the side that is the right one on the screen. */
  private pin(hang: marksTypes.Hang, cam: threeTypes.PerspectiveCamera): Pick<airtagTypes.AirTag, 'at' | 'anchor'> {
    const { root } = this.rack;
    if (hang.kind === 'over') {
      const [x, y, z] = hang.at;
      root.localToWorld(AT.set(mm(x), mm(y), mm(z)));
      return { at: [AT.x, AT.y, AT.z], anchor: 'c' };
    }
    root.worldToLocal(EYE.copy(cam.position));
    const front = EYE.z > mm((hang.front + hang.rear) / 2);
    root.localToWorld(AT.set(mm(front ? hang.x : -hang.x), mm(hang.y), mm(front ? hang.front : hang.rear)));
    return { at: [AT.x, AT.y, AT.z], anchor: 'l' };
  }

  dispose(): void {
    this.light?.dispose();
    this.light = null;
    this.root.removeFromParent();
  }
}
