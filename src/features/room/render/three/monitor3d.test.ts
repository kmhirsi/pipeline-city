import { assert, describe, expect, it } from 'vitest';
import { Box3, InstancedMesh, Mesh, MeshStandardMaterial, Raycaster, ShaderLib, Vector3 } from 'three';
import type * as threeTypes from 'three';
import {
  DESK_Y,
  MONITOR,
  MONITOR_POWER,
  SCREEN,
  setLayoutTier,
  VIDEO_SOCKET,
} from '@/features/board/render/layout/layout';
import { MONITOR_Z } from './roomplan';
import { MONITOR_PLUG, monitorBody, monitorPlan, monitorSeats } from './monitor3d';
import type * as monitor3dTypes from './monitor3d';
import { terminalBody, textPanel, textScreen } from './monitorterm';

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

const isCompileParams = (x: unknown): x is threeTypes.WebGLProgramParametersWithUniforms =>
  typeof x === 'object' && x !== null && 'vertexShader' in x && 'fragmentShader' in x && 'uniforms' in x;
/** A renderer as far as the foot's patch reaches into one (it does not). */
const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer => typeof x === 'object' && x !== null && 'render' in x;
const isMesh = (o: threeTypes.Object3D): o is threeTypes.Mesh => o instanceof Mesh;
/** The materials under `root` that compile to the program `key` (each once: the foot's plate and its boss share one). */
function materialsKeyed(root: threeTypes.Object3D, key: string): threeTypes.Material[] {
  const out = new Set<threeTypes.Material>();
  root.traverse((o) => {
    if (isMesh(o) && !Array.isArray(o.material) && o.material.customProgramCacheKey().endsWith(key)) {
      out.add(o.material);
    }
  });
  return [...out];
}

/** The triangles of every mesh under `root`. */
function trianglesOf(root: threeTypes.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (isMesh(o)) {
      const g = o.geometry,
        count = g.index ? g.index.count : g.getAttribute('position').count;
      n += (count / 3) * (o instanceof InstancedMesh ? o.count : 1);
    }
  });
  return n;
}

/** The box round the solid meshes under `root` (not the see-through ones: the foot's soft shadow on the desk reaches past the foot). */
function solidBox(root: threeTypes.Object3D): Box3 {
  const b = new Box3();
  root.traverse((o) => {
    if (isMesh(o) && !Array.isArray(o.material) && !o.material.transparent) {
      b.expandByObject(o);
    }
  });
  return b;
}

const MM = 23;
const inside = (p: readonly number[], b: monitor3dTypes.MonitorBox) => {
  assert.exists(p[0]);
  return (
    p[0] > b.r.x &&
    must(p[0]) < b.r.x + b.r.w &&
    -must(p[1]) > b.r.y &&
    -must(p[1]) < b.r.y + b.r.h &&
    must(p[2]) > b.z0 &&
    must(p[2]) < b.z1
  );
};

describe('the 3D monitor', () => {
  it('stands its column on the foot, the foot on the desk, and holds the panel at the bracket', () => {
    for (const t of [0, 2]) {
      setLayoutTier(t, t);
      const p = monitorPlan(MONITOR, DESK_Y, MONITOR_Z);
      expect(p.foot.r.y + p.foot.r.h, `tier ${t}`).toBeCloseTo(DESK_Y);
      expect(p.column.r.y + p.column.r.h, `tier ${t} the column goes into the foot`).toBeGreaterThan(p.foot.r.y);
      expect(p.column.r.y, `tier ${t} the column reaches over the bracket`).toBeLessThan(p.vesa.y - 50 * MM);
      expect(p.column.z1, `tier ${t} the column behind the boss`).toBeLessThanOrEqual(p.boss.z0 + 2.2 * MM);
      expect(p.column.z0, `tier ${t} the column on the foot`).toBeGreaterThan(p.foot.z0);
      // a real 27 inch picture and its stand at the machine's scale: a 279 x 176 mm foot, a 78 mm column
      expect(SCREEN.w / MM).toBeCloseTo(598, 0);
      expect(SCREEN.w / SCREEN.h).toBeCloseTo(16 / 9);
      expect(p.foot.r.w / MM).toBeCloseTo(279, 0);
      expect((p.foot.z1 - p.foot.z0) / MM).toBeCloseTo(176, 0);
      expect(p.column.r.w / MM).toBeCloseTo(78, 0);
      // the housing inside the panel's outline
      for (const b of [p.hump, p.boss]) {
        expect(b.r.x).toBeGreaterThan(MONITOR.x);
        expect(b.r.x + b.r.w).toBeLessThan(MONITOR.x + MONITOR.w);
        expect(b.r.y).toBeGreaterThan(MONITOR.y);
        expect(b.r.y + b.r.h).toBeLessThan(MONITOR.y + MONITOR.h);
      }
    }
  });

  it('lets the cables out where the layout has them, clear of the housing, under the panel', () => {
    for (const t of [0, 2]) {
      setLayoutTier(t, t);
      const s = monitorSeats(MONITOR, MONITOR_Z),
        p = monitorPlan(MONITOR, DESK_Y, MONITOR_Z);
      expect(s.video.at[0]).toBeCloseTo(VIDEO_SOCKET.x);
      expect(s.power.at[0]).toBeCloseTo(MONITOR_POWER.x);
      for (const seat of [s.video, s.power]) {
        for (const b of [p.panel, p.hump, p.boss, p.column, p.foot]) {
          expect(inside(seat.at, b), `tier ${t}`).toBe(false);
        }
        // the plug's end hangs under the panel, over the desk
        const end = -(seat.at[1] + seat.axis[1] * MONITOR_PLUG.l);
        expect(end).toBeGreaterThan(MONITOR.y + MONITOR.h);
        expect(end + MONITOR_PLUG.h).toBeLessThan(DESK_Y);
      }
    }
  });

  it('builds a body that stays inside its plan', () => {
    setLayoutTier(0, 0);
    const p = monitorPlan(MONITOR, DESK_Y, 0),
      b = solidBox(monitorBody(MONITOR, SCREEN, { deskY: DESK_Y, z0: 0 }));
    expect(b.min.y).toBeGreaterThanOrEqual(-DESK_Y - 1);
    expect(b.max.y).toBeLessThanOrEqual(-MONITOR.y + 1);
    expect(b.min.z).toBeGreaterThanOrEqual(p.foot.z0 - 1);
    expect(b.max.z).toBeLessThanOrEqual(p.foot.z1 + 1);
    expect(b.min.x).toBeGreaterThanOrEqual(MONITOR.x - 1);
    expect(b.max.x).toBeLessThanOrEqual(MONITOR.x + MONITOR.w + 1);
  });

  it('keeps the body inside its triangle budget', () => {
    setLayoutTier(0, 0);
    const n = trianglesOf(monitorBody(MONITOR, SCREEN, { deskY: DESK_Y, z0: 0 }));
    expect(n).toBeGreaterThan(4000);
    expect(n).toBeLessThan(12_000);
  });

  it('builds the text monitor on the same plan: another shell, the same desk, the same cable seats', () => {
    for (const t of [0, 2]) {
      setLayoutTier(t, t);
      const p = monitorPlan(MONITOR, DESK_Y, 0),
        body = terminalBody(MONITOR, { deskY: DESK_Y, z0: 0 }),
        b = solidBox(body),
        shell = textPanel(MONITOR),
        pic = textScreen(MONITOR);
      expect(b.min.y).toBeGreaterThanOrEqual(-DESK_Y - 1);
      expect(b.max.y).toBeLessThanOrEqual(-MONITOR.y + 1);
      expect(b.min.z).toBeGreaterThanOrEqual(p.foot.z0 - 1);
      expect(b.max.z).toBeLessThanOrEqual(p.foot.z1 + 1);
      expect(b.min.x).toBeGreaterThanOrEqual(shell.x - 1);
      expect(b.max.x).toBeLessThanOrEqual(shell.x + shell.w + 1);
      // (a 16:10 picture inside the shell, which is narrower than the graphics monitor's)
      expect(pic.w / pic.h).toBeCloseTo(1.6);
      expect(pic.y + pic.h).toBeLessThan(shell.y + shell.h);
      expect(shell.w).toBeLessThan(MONITOR.w);
      // (478 x 320 mm, on the graphics monitor's bottom edge)
      expect([Math.round(shell.w / MM), Math.round(shell.h / MM)]).toStrictEqual([478, 320]);
      expect(shell.y + shell.h).toBeCloseTo(MONITOR.y + MONITOR.h);
      // the cables' seats are the plan's, and they are under this shell too
      for (const seat of Object.values(monitorSeats(MONITOR, 0))) {
        expect(seat.at[0]).toBeGreaterThan(shell.x);
        expect(seat.at[0]).toBeLessThan(shell.x + shell.w);
      }
      expect(trianglesOf(body)).toBeLessThan(12_000);
    }
  });

  it('leaves the picture free: nothing of the body stands before either panel (the picture is at 180 to 184)', () => {
    setLayoutTier(0, 0);
    const mount = { deskY: DESK_Y, z0: 0 },
      ray = new Raycaster();
    for (const [body, pic] of [
      [terminalBody(MONITOR, mount), textScreen(MONITOR)],
      [monitorBody(MONITOR, SCREEN, mount), SCREEN],
    ] as const) {
      body.updateMatrixWorld(true);
      for (const [u, v] of [
        [0.01, 0.01],
        [0.5, 0.5],
        [0.99, 0.01],
        [0.3, 0.99],
      ] as const) {
        ray.set(new Vector3(pic.x + pic.w * u, -(pic.y + pic.h * v), 5000), new Vector3(0, 0, -1));
        expect(must(ray.intersectObject(body, true)[0]).point.z).toBeLessThan(184);
      }
    }
  });

  it("lights the foot's plate without the window's stand-in spot, on the stand's finish with a program of its own", () => {
    setLayoutTier(0, 0);
    const feet = materialsKeyed(monitorBody(MONITOR, SCREEN, { deskY: DESK_Y, z0: 0 }), '|noStandIn');
    expect(feet).toHaveLength(1);
    const foot = must(feet[0]);
    assert.instanceOf(foot, MeshStandardMaterial);
    expect([foot.color.getHex(), foot.roughness, foot.metalness]).toStrictEqual([0xb9_ba_bf, 0.4, 0.9]);
    const sh = { vertexShader: '', fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} },
      renderer = { render: () => null };
    assert(isCompileParams(sh));
    assert(isRenderer(renderer));
    foot.onBeforeCompile(sh, renderer);
    // (the whole chunk is in, with the one line more: a new three that words the spot's line another way fails here)
    expect(sh.fragmentShader).not.toContain('#include <lights_fragment_begin>');
    expect(sh.fragmentShader).toContain('abs( spotLight.decay - 0.800 ) < 0.001 ) { directLight.color = vec3( 0.0 );');
  });
});
