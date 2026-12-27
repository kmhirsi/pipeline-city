// Dev only: a contact sheet (docs/render/rack.md "The pose player"): moments of one movement side by side in the preview's studio, to judge it by eye.
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { studio } from '@/core/render/three/viewer';
import { makeVeil } from '../air/ribbons';
import { PAIR_GEAR } from './gearlist';
import { RACKS, mm } from './plan';
import { CARDS, PLAYS, playPose } from './plays';
import type * as playsTypes from './plays';
import { shutPose } from './poses';
import type * as posesTypes from './poses';
import { Rack } from './rack';
import type { ServerFit } from './serverfit';
import { runningState } from './state';
import type * as stateTypes from './state';

/** One picture of a sheet. */
interface Shot {
  pose?: Partial<posesTypes.ServerPose>;
  eye?: Partial<playsTypes.Eye>;
  name?: string;
}

/** What a sheet shows: a movement at `n` moments, or the `shots` given; `size`: a cell's in pixels. */
interface SheetOptions {
  play?: playsTypes.PlayName;
  from?: number;
  to?: number;
  n?: number;
  cols?: number;
  size?: readonly [number, number];
  eye?: Partial<playsTypes.Eye>;
  rack?: keyof typeof RACKS;
  shots?: readonly Shot[];
  state?: Partial<stateTypes.ServerState>;
  overlay?: stateTypes.ServerState['overlay'];
  /** How hard the server works (0 to 1). */
  work?: number;
  cards?: ServerFit['cards'];
}

/** A lens's veil for the studio: lighter than the room's, as the studio has no glow of its own. */
const STUDIO_VEIL = [0.3, 0.32, 0.42] as const;
const REST: playsTypes.Eye = { at: [0, 40, 0], yaw: 30, pitch: 25, off: 1400 };

/** Stands the camera at an eye of the server whose frame stands at (`y`, `z`) in the rack. */
function standAt(cam: PerspectiveCamera, eye: playsTypes.Eye, origin: Vector3): void {
  const yaw = MathUtils.degToRad(eye.yaw),
    pitch = MathUtils.degToRad(eye.pitch),
    at = new Vector3(...eye.at.map((v) => mm(v))).add(origin),
    r = mm(eye.off),
    flat = r * Math.cos(pitch);
  cam.position.set(at.x + flat * Math.sin(yaw), at.y + r * Math.sin(pitch), at.z + flat * Math.cos(yaw));
  cam.lookAt(at);
}

/** The moments a sheet shows. */
function shotsOf({ shots, play, from = 0, to = 1, n = 8, rack = 'half' }: SheetOptions): readonly Shot[] {
  return (
    shots ??
    Array.from({ length: n }, (_, i) => {
      const u = from + ((to - from) * i) / Math.max(1, n - 1);
      return { pose: play ? playPose(play, u, rack === 'full') : {}, name: `${play ?? ''} ${u.toFixed(2)}` };
    })
  );
}

/** The upper server in a pose, a second later: an overlay and a glow ease in. */
function settle(rack: Rack, o: SheetOptions, pose: Shot['pose']): void {
  rack.pose(1, { ...shutPose(), ...pose });
  rack.show(1, { ...runningState(o.work), overlay: o.overlay ?? 'none', ...o.state });
  for (let f = 0; f < 20; f++) {
    rack.frame(0.05);
  }
}

/** The sheet's canvas. */
export function sheet(o: SheetOptions): HTMLCanvasElement {
  const { play, cols = 4, size = [480, 360], rack: kind = 'half' } = o,
    [w, h] = size,
    set = studio(true, true),
    rack = new Rack(RACKS[kind], PAIR_GEAR, [{}, { cards: o.cards ?? CARDS[kind] }]),
    cam = new PerspectiveCamera(32, w / h, mm(20), mm(9000)),
    canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d'),
    shots = shotsOf(o);
  rack.root.traverse((x) => {
    x.castShadow = true;
  });
  canvas.width = w * cols;
  canvas.height = h * Math.ceil(shots.length / cols);
  set.renderer.setPixelRatio(1);
  set.renderer.setSize(w, h, false);
  set.scene.add(rack.root);
  if (o.overlay !== undefined && o.overlay !== 'none') {
    set.scene.add(makeVeil(STUDIO_VEIL));
  }
  rack.root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(rack.root),
    origin = rack.servers[1]?.root.parent?.position.clone() ?? new Vector3();
  set.place({ size: box.getSize(new Vector3()), centre: box.getCenter(new Vector3()) });
  for (const [i, s] of shots.entries()) {
    settle(rack, o, s.pose);
    standAt(cam, { ...REST, ...(play ? PLAYS[play].eye : {}), ...o.eye, ...s.eye }, origin);
    rack.see(cam, h);
    set.renderer.render(set.scene, cam);
    const [x, y] = [(i % cols) * w, Math.floor(i / cols) * h];
    if (pen) {
      pen.fillStyle = '#2b2d31';
      pen.fillRect(x, y, w, h);
      pen.drawImage(set.renderer.domElement, x, y);
      pen.fillStyle = '#fff';
      pen.font = '15px sans-serif';
      pen.fillText(s.name ?? '', x + 8, y + 20);
    }
  }
  rack.dispose();
  set.renderer.dispose();
  return canvas;
}
