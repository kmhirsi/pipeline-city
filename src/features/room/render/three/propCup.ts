// The cup of matcha steaming on its cork coaster (`props3d.ts`): its shape and glaze in `propCupGlaze.ts`, the coaster in `propCoaster.ts`.
import { CylinderGeometry, Group, LatheGeometry, Mesh, Sprite, SpriteMaterial } from 'three';
import { SEG, paint, place } from '@/core/render/three/geometry';
import { noStandIn } from '@/core/render/three/lightmapmix';
import { mat } from '@/core/render/three/materials';
import { seeThrough } from '@/core/render/three/pick';
import type { V3 } from '@/core/render/three/rope';
import { TEA, shadeOf } from './palette';
import { COASTER_T, coaster } from './propCoaster';
import { cupProfile, glazeMaps } from './propCupGlaze';
import { MM } from './propUnits';

export interface Cup {
  root: Group;
  wisps: Sprite[];
  top: V3;
}

/** The matcha's surface over the cup's foot (the rim is at 78.8), and the surface's radius: a hair into the cup's wall. */
const FILL = 73.5,
  FILL_R = 30.6;
/** The cup, thrown by hand: a touch out of round. And its turn on the coaster (radians). The matcha in it takes both. */
const ROUND = [1.012, 1, 0.99] as const,
  TURN = 2.1;

/** The glazed cup, in mm, on the coaster's top. */
function yunomi(): Mesh {
  const profile = cupProfile();
  const glaze = mat(0xff_ff_ff, { ...glazeMaps(profile), roughness: 1 });
  const cup = place(new Mesh(new LatheGeometry(profile.pts, SEG.cupLathe), glaze));
  cup.scale.set(...ROUND);
  cup.rotation.y = TURN;
  cup.position.y = COASTER_T;
  return cup;
}

/** The matcha's tones under its foam (`TEA`): the liquid in the middle, its deep swirls, and the shade at the cup's wall. */
const FOAM = `#${TEA.toString(16).padStart(6, '0')}`,
  BODY = shadeOf('#59811e', FOAM),
  DEEP = shadeOf('#466c16', FOAM),
  WALL_SHADE = shadeOf('#2c4410', FOAM);

/** A number from 0 to 1 that depends on `k` alone (the same foam at every load). */
const hash = (k: number): number => Math.abs(Math.sin(k * 12.9898) * 43_758.5453) % 1;

/** The whisk's marks: fine bubbles of foam, few in the middle and close at the rim, and some darker pits in the foam ring. */
function bubbles(c: CanvasRenderingContext2D, w: number): void {
  const m = w / 2;
  for (let k = 0; k < 1500; k++) {
    // (the square root spreads them evenly; the power pushes them to the rim)
    const far = Math.sqrt(hash(k)) ** 0.6 * 0.97 * m,
      turn = hash(k + 0.5) * Math.PI * 2,
      wide = (0.5 + 1.3 * hash(k + 0.75)) * (w / 256),
      pit = far > 0.8 * m && k % 5 === 0;
    c.fillStyle = pit ? DEEP : '#ffffff';
    c.globalAlpha = pit ? 0.5 : 0.25 + 0.5 * hash(k + 0.25);
    c.beginPath();
    c.arc(m + Math.cos(turn) * far, m + Math.sin(turn) * far, wide, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

/**
 * The matcha's surface, over the foam's colour (`TEA`): the liquid in the middle under a thin foam, a swirl the whisk left, the foam's fine
 * bubbles closing to a pale ring at the rim, and the wall's shade at the very edge. The disc's caps map the square.
 */
const matchaTop = () =>
  paint({ w: 256, h: 256 }, (c, w) => {
    const m = w / 2,
      gr = c.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, BODY);
    gr.addColorStop(0.62, BODY);
    gr.addColorStop(0.8, '#ffffff');
    gr.addColorStop(0.93, '#ffffff');
    gr.addColorStop(1, WALL_SHADE);
    c.fillStyle = gr;
    c.fillRect(0, 0, w, w);
    // the swirl: two soft arcs off the middle
    c.strokeStyle = DEEP;
    c.lineCap = 'round';
    c.globalAlpha = 0.28;
    for (const [r, a0, wide] of [
      [0.3, 0.4, 0.07],
      [0.46, 3.3, 0.05],
    ] as const) {
      c.lineWidth = wide * w;
      c.beginPath();
      c.arc(m * 0.94, m * 1.05, r * m, a0, a0 + 2.2);
      c.stroke();
    }
    bubbles(c, w);
  });

/** The steam: thin wisps, faint (tea, not a boiling kettle). */
function steamWisps(g: Group): Sprite[] {
  const wispTex = paint({ w: 32, h: 96 }, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.setTransform(1, 0, 0, h / w, 0, 0);
    c.fillStyle = gr;
    c.fillRect(0, 0, w, w);
  });
  return Array.from({ length: 9 }, (_, i) => {
    const s = new Sprite(
      new SpriteMaterial({
        map: wispTex,
        transparent: true,
        depthWrite: false,
        opacity: 0,
        rotation: ((i % 3) - 1) * 0.35,
      }),
    );
    g.add(seeThrough(s));
    return s;
  });
}

/**
 * A Japanese tea cup (a yunomi, 68 mm across, 79 tall) of whisked matcha on a cork coaster, at the spot (x, z) on the desk: an
 * ash glaze, oatmeal white, pooling blue-grey where it ran thick at its edge and thinning brown at the lip, the toasted clay bare under it;
 * the matcha a soft green under its paler foam, 5 mm under the rim, steaming faintly. Real sizes.
 */
export function teaCup(x: number, deskY: number, z: number): Cup {
  const g = new Group();
  // (foam: matt, no metal. It takes no shadow of its own: the wall's shade is in its map)
  const foam = mat(TEA, { map: matchaTop(), roughness: 0.2, metalness: 0 }),
    tea = new Mesh(new CylinderGeometry(FILL_R, FILL_R, 0.4, SEG.lathe), noStandIn(foam));
  tea.scale.set(...ROUND);
  tea.rotation.y = TURN;
  tea.position.y = COASTER_T + FILL;
  const held = new Group();
  held.add(yunomi(), tea, ...coaster());
  held.scale.setScalar(MM);
  held.position.set(x, -deskY, z);
  g.add(held);
  const wisps = steamWisps(g);
  return { root: g, wisps, top: [x, -deskY + (COASTER_T + FILL) * MM, z] };
}

/** The steam at game time t (s): wisps rise slowly from the tea, lean and widen as they go, and fade, each on its own phase. */
export function steam(m: Cup, t: number): void {
  for (const [i, p] of m.wisps.entries()) {
    const life = (t / 6 + i / m.wisps.length) % 1,
      sway = Math.sin(t * 0.6 + i * 2.3) * 220 * life + Math.cos(i * 1.9) * 160;
    p.position.set(m.top[0] + sway, m.top[1] + 150 + life * 1700, m.top[2] + Math.sin(i * 3.1) * 140);
    p.scale.set(160 + life * 380, 480 + life * 700, 1);
    p.material.opacity = 0.13 * Math.sin(life * Math.PI) ** 1.5;
  }
}
