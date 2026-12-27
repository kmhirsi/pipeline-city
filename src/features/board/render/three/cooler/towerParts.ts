// The tower cooler's fin stack and fans (cooler3d.ts): the fins under a cover, by the look (`towerLooks.ts`), and a 120 mm fan on each end held by its
// wire clips, both blowing west.
import { Mesh, PlaneGeometry, Shape, Vector2 } from 'three';
import { FAN_SCREW, SEG, extrude, instanced, rectBox, rounded, softBox, tube } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { tag } from '@/core/render/three/pick';
import { badgeTex, brushed as streaks, tiled } from '../casekit3d';
import { fanPart } from '../fans3d';
import { ACCENT } from './look';
import { FIN0, FIN1, STACK, TOWER_FAN, TOWER_ZC, coolerFanBox, spotOf } from './plan';
import type { TowerLook } from './towerLooks';
import type { FanFit, Group, MeshStandardMaterial, Spin } from './types';

type Stack = TowerLook['stacks'][number];

/** A notch for a fan's wire clip in a fin's edge at `cx`, from the edge at `yy` in to `yy + d`. */
const notch = (cx: number, yy: number, d: number): [number, number][] => [
  [cx - 12, yy],
  [cx - 12, yy + d],
  [cx + 12, yy + d],
  [cx + 12, yy],
];

/** A tower fin seen from the glass: the stack's outline, its east edge waved where the air comes in, a notch near each corner for the fans' wire clips. */
function finShape({ x, w }: Stack): Shape {
  const { y, h } = STACK,
    e = x + w,
    s = y + h,
    pts: [number, number][] = [[x, y], ...notch(x + 60, y, 30), ...notch(e - 60, y, 30), [e, y]];
  for (let k = 1; k < 28; k++) {
    pts.push([k % 2 ? e - 34 : e, y + (k * h) / 28]);
  }
  pts.push([e, s], ...notch(e - 60, s, -30).toReversed(), ...notch(x + 60, s, -30).toReversed(), [x, s]);
  return new Shape(pts.map(([px, py]) => new Vector2(px, -py)));
}

/**
 * A tower fan's two wire clips (`face`: the x of the fan's outer face, `notch`: the x of the fins' clip notches): each hooks the fan's two corner
 * holes on one side, runs along that side and presses into the notches down the stack's edge.
 */
function wireClips(g: Group, at: { face: number; notch: number }, m: MeshStandardMaterial) {
  const { face, notch: nx } = at,
    { y, h } = STACK,
    yc = y + h / 2,
    a = TOWER_FAN * FAN_SCREW,
    e = Math.sign(face),
    z = TOWER_ZC,
    f = face + e * 14,
    n = nx + e * 70;
  for (const s of [-1, 1]) {
    const edge = s < 0 ? y : y + h,
      out = edge + s * 14,
      hole = yc + s * a,
      into = edge - s * 16;
    const pts: [number, number, number][] = [
      [face - e * 90, hole, z - a],
      [f, hole, z - a],
      [f, out, z - a + 60],
      [n, out, z - 70],
      [nx, into, z],
      [n, out, z + 70],
      [f, out, z + a - 60],
      [f, hole, z + a],
      [face - e * 90, hole, z + a],
    ];
    const path = rounded(
      pts.map(([px, py, pz]) => [px, -py, pz]),
      30,
      SEG.cornerTight,
    );
    g.add(tube(path, { r: 12, sides: SEG.frameBar }, m));
  }
}

/** A cover on the top fin of one stack; the standard one is dark, with a brushed plate let into it and a light line down each long edge. */
function cover(g: Group, { x, w }: Stack, look: TowerLook): void {
  const { y, h } = STACK;
  g.add(
    softBox(
      { x: x - 10, y: y - 10, w: w + 20, h: h + 20 },
      FIN1,
      FIN1 + 60,
      mat(look.cover, { metalness: 0.4, roughness: 0.42 }),
      24,
    ),
  );
  if (look.plate) {
    return;
  }
  const plate = mat(0x95_9a_a3, { metalness: 0.8, roughness: 0.3, map: tiled(streaks(), 1, 4) });
  g.add(rectBox({ x: x + 90, y: y + 120, w: w - 180, h: h - 240 }, FIN1 + 60, FIN1 + 64, plate));
  const accent = mat(ACCENT.tower, { roughness: 0.4, metalness: 0.3 });
  for (const ax of [x + 34, x + w - 58]) {
    g.add(rectBox({ x: ax, y: y + 60, w: 24, h: h - 120 }, FIN1 + 60, FIN1 + 66, accent));
  }
}

/** The gold plate that joins the two towers, with the maker's name cut into it. */
function goldPlate(g: Group): void {
  const r = { x: STACK.x + 40, y: STACK.y + STACK.h / 2 - 110, w: STACK.w - 80, h: 860 },
    z = FIN1 + 84,
    grain = tiled(streaks(), 1, 1);
  g.add(softBox(r, FIN1 + 58, z, mat(0xd4_af_5f, { metalness: 0.85, roughness: 0.32, map: grain }), 10));
  const print = badgeTex('tower-kame', 1024, 512, 'kame', '#2a2210', null, null, { h: 0.5 });
  if (print) {
    const m = mat(0xff_ff_ff, { map: print, transparent: true, depthWrite: false, roughness: 0.6 });
    const name = new Mesh(new PlaneGeometry(r.w * 0.9, r.w * 0.45), m);
    name.position.set(r.x + r.w / 2, -(r.y + r.h / 2), z + 1);
    g.add(name);
  }
}

/** The fins: plates in the board's plane, the air passing between them east to west, in one stack or in two with a gap; the cover on the top fin. */
export function towerFins(g: Group, fin: MeshStandardMaterial, look: TowerLook): void {
  const { fins: n, thick } = look,
    pitch = (FIN1 - FIN0 - thick) / (n - 1);
  for (const stack of look.stacks) {
    const plate = extrude(finShape(stack), { depth: thick, bevelEnabled: false });
    g.add(
      instanced(
        plate,
        fin,
        Array.from({ length: n }, (_, k) => ({ x: 0, y: 0, z: FIN0 + k * pitch })),
      ),
    );
    cover(g, stack, look);
  }
  if (look.plate) {
    goldPlate(g);
  }
}

/** The fans fitted on the ends, their axes along the fins (the light on the face that looks out), each held by its wire clips of `m`. */
export function towerFans(g: Group, rig: { spins: Spin[]; fans: readonly FanFit[] }, m: MeshStandardMaterial): void {
  const { x, w } = STACK;
  for (const fan of rig.fans) {
    const spot = spotOf(fan),
      b = coolerFanBox('cooler-tower', spot);
    if (!b) {
      throw new Error('the tower cooler has a box for every fan spot');
    }
    const f = fanPart(fan.spec, TOWER_FAN, { depth: b.r.w, ringSide: spot ? -1 : 1 });
    f.root.position.set(b.r.x + b.r.w / 2, -(b.r.y + b.r.h / 2), TOWER_ZC);
    f.root.rotation.y = Math.PI / 2;
    g.add(tag(f.root, fan.id));
    rig.spins.push({ ...f.spin, needs: 'cpufan', fixed: ACCENT.tower });
    wireClips(g, { face: spot ? b.r.x : b.r.x + b.r.w, notch: spot ? x + 60 : x + w - 60 }, m);
  }
}
