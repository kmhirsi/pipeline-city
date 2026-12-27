// Dev only: a contact sheet (docs/render/rack.md "The pose player"): moments of one movement side by side in the preview's studio, to judge it by eye.
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { studio } from '@/core/render/three/viewer';
import { RACKS, mm } from './plan';
import { PLAYS, playPose } from './plays';
import type * as playsTypes from './plays';
import type { ServerPose } from './poses';
import { Rack } from './rack';
import type { ServerFit } from './server';
import type { ServerState } from './state';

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
  shots?: readonly { pose?: Partial<ServerPose>; eye?: Partial<playsTypes.Eye>; name?: string }[];
  state?: ServerState;
  cards?: ServerFit['cards'];
}

/** The cards the views show in each rack's server. */
export const CARDS: Record<keyof typeof RACKS, NonNullable<ServerFit['cards']>> = {
  half: [{ kind: 'nic', visual: 'nic-10g' }],
  full: [
    { kind: 'gpu', visual: 'gpu-2' },
    { kind: 'nic', visual: 'nic-40g' },
    { kind: 'gpu', visual: 'gpu-3' },
  ],
};
const REST: playsTypes.Eye = { at: [0, 40, 0], yaw: 30, pitch: 25, off: 1400 };

/** Stands the camera at an eye of the server whose frame stands at (`y`, `z`) in the rack. */
export function standAt(cam: PerspectiveCamera, eye: playsTypes.Eye, origin: Vector3): void {
  const yaw = MathUtils.degToRad(eye.yaw),
    pitch = MathUtils.degToRad(eye.pitch),
    at = new Vector3(...eye.at.map((v) => mm(v))).add(origin),
    r = mm(eye.off),
    flat = r * Math.cos(pitch);
  cam.position.set(at.x + flat * Math.sin(yaw), at.y + r * Math.sin(pitch), at.z + flat * Math.cos(yaw));
  cam.lookAt(at);
}

/** The sheet's canvas. */
export function sheet(o: SheetOptions): HTMLCanvasElement {
  const { play, from = 0, to = 1, n = 8, cols = 4, size = [480, 360], rack: kind = 'half' } = o,
    [w, h] = size,
    set = studio(true, true),
    rack = new Rack(RACKS[kind], [{}, { cards: o.cards ?? CARDS[kind] }]),
    cam = new PerspectiveCamera(32, w / h, mm(20), mm(9000)),
    canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d'),
    shots =
      o.shots ??
      Array.from({ length: n }, (_, i) => {
        const u = from + ((to - from) * i) / Math.max(1, n - 1);
        return { pose: play ? playPose(play, u, kind === 'full') : {}, name: `${play ?? ''} ${u.toFixed(2)}` };
      });
  rack.root.traverse((x) => {
    x.castShadow = true;
  });
  canvas.width = w * cols;
  canvas.height = h * Math.ceil(shots.length / cols);
  set.renderer.setPixelRatio(1);
  set.renderer.setSize(w, h, false);
  set.scene.add(rack.root);
  rack.root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(rack.root),
    [, server] = rack.servers,
    origin = new Vector3(0, server?.root.position.y ?? 0, mm(RACKS[kind].rail));
  set.place({ size: box.getSize(new Vector3()), centre: box.getCenter(new Vector3()) });
  for (const [i, s] of shots.entries()) {
    rack.pose(1, s.pose ?? {});
    rack.run(1 + i * 0.1);
    if (o.state) {
      server?.show(o.state);
    }
    standAt(cam, { ...REST, ...(play ? PLAYS[play].eye : {}), ...o.eye, ...('eye' in s ? s.eye : {}) }, origin);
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
