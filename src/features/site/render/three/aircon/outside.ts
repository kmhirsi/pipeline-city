// The unit that stands outside, behind the wall: its fan, the warm coil (cut, so that the fan shows), the compressor with the small tank before it, and the
// expansion valve. The room has no window on that side, so it shows only with the inside of the unit, through the wall (`xray.ts`).
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { fanRotor, paint, place, shareTex, tube } from '@/core/render/three/geometry';
import { isMesh } from '@/core/render/three/nodes';
import { copper } from '@/features/board/render/three/cooler/look';
import { badgeTex, block, decal, face, looks, mat, mm, rod } from '@/features/board/render/three/rack/gear/parts';
import { bent, finFace } from './inside';
import { OUTSIDE } from './plan';
import { throughWall } from './xray';

const { x: X, y: Y, z: Z, fan: FAN, coil: COIL, compressor: COMP, tank: TANK, valve: VALVE } = OUTSIDE;

/** A dark ground behind it with soft edges: the wall is out of the way there. */
function ground(): Mesh {
  const map = shareTex(
      paint({ w: 256, h: 256 }, (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.filter = 'blur(14px)';
        c.fillStyle = '#fff';
        c.fillRect(34, 34, w - 68, h - 68);
      }),
    ),
    m = new MeshBasicMaterial({
      color: 0x06_0a_10,
      alphaMap: map,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    }),
    [w, h] = [(X[1] - X[0]) * 1.42, (Y[1] - Y[0]) * 1.42],
    o = new Mesh(new PlaneGeometry(mm(w), mm(h)), m);
  o.position.set(mm((X[0] + X[1]) / 2), mm((Y[0] + Y[1]) / 2), mm(Z[0] - 10));
  return o;
}

/** Its body, cut open on this side: the floor, the posts, the wall between the fan and the compressor. */
function body(): Group {
  const g = new Group(),
    pale = mat(0x95_9a_a3, { roughness: 0.5, metalness: 0.2 }),
    [x0, x1] = X,
    [y0, y1] = Y,
    [z0, z1] = Z,
    t = 5;
  g.add(
    block({ x: [x0, x1], y: [y0, y0 + 10], z: [z0, z1] }, pale, 2),
    block({ x: [x0, x1], y: [y1 - 8, y1], z: [z0, z0 + 60] }, pale, 2),
    block({ x: [-498, -494], y: [y0 + 10, y1 - 60], z: [z0 + 10, z1 - 60] }, pale),
    // (the front, which looks away: only its ring round the fan)
    block({ x: [x0, -390], y: [y0, y1], z: [z0, z0 + t] }, pale),
    block({ x: [FAN.x + FAN.r + 14, x1], y: [y0, y1], z: [z0, z0 + t] }, pale),
  );
  for (const x of [x0, x1 - 16]) {
    g.add(block({ x: [x, x + 16], y: [y0, y1], z: [z1 - 16, z1] }, pale, 2));
  }
  const ring = Array.from({ length: 49 }, (_, k): [number, number, number] => {
    const a = (k / 48) * 2 * Math.PI;
    return [mm(FAN.x + (FAN.r + 8) * Math.cos(a)), mm(FAN.y + (FAN.r + 8) * Math.sin(a)), mm(FAN.z - 40)];
  });
  g.add(tube(ring, { r: mm(6), sides: 8, segs: 96 }, looks().satin));
  for (const s of [-1, 1]) {
    g.add(
      rod(
        {
          a: [mm(FAN.x + s * 40), mm(y0), mm(FAN.z + 46)],
          b: [mm(FAN.x + s * 40), mm(y1 - 8), mm(FAN.z + 46)],
          r: mm(4),
        },
        pale,
      ),
    );
  }
  g.add(
    rod(
      { a: [mm(FAN.x), mm(FAN.y), mm(FAN.z + 20)], b: [mm(FAN.x), mm(FAN.y), mm(FAN.z + 62)], r: mm(38), sides: 24 },
      looks().steel,
    ),
  );
  return g;
}

function coil(): Group {
  const g = new Group(),
    { x0, x1, y0, y1, z, thick: t } = COIL,
    m = copper();
  g.add(
    block(
      { x: [x0, x1], y: [y0, y1], z: [z - t / 2 + 1, z + t / 2 - 1] },
      mat(0x4e_53_60, { metalness: 0.5, roughness: 0.6 }),
    ),
  );
  for (const s of [1, -1]) {
    // (wider apart than they are: it is only seen from the room, where true ones are a flat grey)
    const f = finFace([x1 - x0, y1 - y0], 0xff_ff_ff, 7);
    f.position.set(mm((x0 + x1) / 2), mm((y0 + y1) / 2), mm(z + (s * t) / 2));
    f.rotation.y = s > 0 ? 0 : Math.PI;
    g.add(f);
  }
  const step = (y1 - y0 - 60) / 7;
  for (let k = 0; k < 7; k++) {
    const y = y1 - 30 - k * step,
      [x, out] = k % 2 === 0 ? [x1, 24] : [x0, -24];
    g.add(
      bent(
        [
          [x, y, z],
          [x + out, y, z],
          [x + out, y - step, z],
          [x, y - step, z],
        ],
        { r: 5, round: 16 },
        m,
      ),
    );
  }
  return g;
}

/** A standing vessel of black steel: a compressor, or the tank before it. */
function vessel({ x, z, r, y0, y1 }: { x: number; z: number; r: number; y0: number; y1: number }): Group {
  const g = new Group(),
    m = mat(0x1d_1e_22, { roughness: 0.42, metalness: 0.3 });
  g.add(rod({ a: [mm(x), mm(y0 + r * 0.3), mm(z)], b: [mm(x), mm(y1 - r * 0.3), mm(z)], r: mm(r), sides: 36 }, m));
  for (const [y, s] of [
    [y0 + r * 0.3, -1],
    [y1 - r * 0.3, 1],
  ] as const) {
    const dome = new SphereGeometry(mm(r), 36, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 1),
      cap = place(new Mesh(dome, m));
    cap.position.set(mm(x), mm(y), mm(z));
    cap.rotation.x = s > 0 ? 0 : Math.PI;
    g.add(cap);
  }
  return g;
}

function compressor(): Group {
  const g = vessel(COMP),
    L = looks(),
    { x, z, r, y0 } = COMP,
    label = badgeTex('aircon-compressor', 256, 256, 'fujin', '#c3c8d0', null, '#1d1e22', { h: 0.3 });
  for (const s of [-1, 1]) {
    g.add(block({ x: [x + s * 62 - 14, x + s * 62 + 14], y: [y0 - 8, y0 - 3], z: [z - 20, z + 20] }, L.steel, 1));
  }
  g.add(
    block({ x: [x - 16, x + 16], y: [COMP.y1 - 3, COMP.y1 + 12], z: [z - 40, z - 12] }, L.plastic, 3),
    decal(face([x - 26, x + 26], [-742, -690]), mm(z + r + 0.6), mat(0xff_ff_ff, { map: label, roughness: 0.6 })),
  );
  return g;
}

/** The expansion valve: a brass body with the coil that turns it. */
function valve(): Group {
  const g = new Group(),
    brass = mat(0xd4_af_5f, { metalness: 0.85, roughness: 0.35 }),
    { x, y, z } = VALVE,
    stem = rod({ a: [mm(x), mm(y - 16), mm(z)], b: [mm(x), mm(y + 16), mm(z)], r: mm(11), sides: 20 }, brass);
  g.add(
    stem,
    rod({ a: [mm(x), mm(y), mm(z)], b: [mm(x + 40), mm(y), mm(z)], r: mm(8), sides: 16 }, brass),
    rod(
      { a: [mm(x + 18), mm(y), mm(z)], b: [mm(x + 42), mm(y), mm(z)], r: mm(19), sides: 24 },
      mat(0x1f_66_78, { roughness: 0.45 }),
    ),
  );
  return g;
}

/** The thin copper: from the compressor through the coil and the valve to the wall. */
function thin(): Mesh[] {
  const m = copper(),
    c = COMP;
  return [
    bent(
      [
        [c.x, c.y1 - 10, c.z],
        [c.x, -520, c.z],
        [-520, -520, c.z],
        [-520, COIL.y1 - 30, COIL.z],
        [COIL.x0, COIL.y1 - 30, COIL.z],
      ],
      { r: 5, round: 24 },
      m,
    ),
    bent(
      [
        [COIL.x0, COIL.y0 + 30, COIL.z],
        [VALVE.x, COIL.y0 + 30, VALVE.z],
        [VALVE.x, VALVE.y - 10, VALVE.z],
      ],
      { r: 5, round: 24 },
      m,
    ),
    bent(
      [
        [VALVE.x, VALVE.y + 10, VALVE.z],
        [VALVE.x, -250, VALVE.z],
        [-820, -250, -160],
        [-820, 70, -160],
      ],
      { r: 5, round: 30 },
      m,
    ),
  ];
}

/** The wide copper: from the wall through the small tank to the compressor. */
function wide(): Mesh[] {
  const m = copper(),
    c = COMP;
  return [
    bent(
      [
        [TANK.x, TANK.y1 - 6, TANK.z],
        [TANK.x, -500, TANK.z],
        [-792, -330, -120],
        [-792, 96, -120],
      ],
      { r: 7.5, round: 30 },
      m,
    ),
    bent(
      [
        [TANK.x, TANK.y0 + 6, TANK.z],
        [TANK.x, TANK.y0 - 18, TANK.z],
        [c.x - c.r - 14, c.y0 + 60, c.z],
        [c.x - c.r + 4, c.y0 + 60, c.z],
      ],
      { r: 7.5, round: 16 },
      m,
    ),
  ];
}

export interface Outside {
  /** Each child is one part. */
  root: Group;
  /** What gets warm, and what turns. */
  coil: Group;
  compressor: Group;
  rotor: Group;
}

export function outsideOf(): Outside {
  const root = new Group(),
    L = looks(),
    warm = coil(),
    pump = new Group(),
    tubes = new Group(),
    rotor = fanRotor(mm(FAN.r), 3, {
      blade: mat(0x95_9a_a3, { roughness: 0.5, side: 2 }),
      hub: L.plastic,
      chord: 0.95,
    });
  root.name = 'aircon outside';
  pump.add(compressor());
  rotor.position.set(mm(FAN.x), mm(FAN.y), mm(FAN.z));
  // (the tank holds the cold gas: it does not glow with the compressor)
  tubes.add(...thin(), ...wide(), vessel(TANK));
  root.add(body(), warm, pump, rotor, valve(), tubes, ground());
  return { root, coil: warm, compressor: pump, rotor };
}

/** Its materials (once each part has its own) show through the wall, and it casts no shadow into the room. */
export function showThrough({ root }: Outside): void {
  root.traverse((o) => {
    if (isMesh(o)) {
      o.castShadow = false;
      o.receiveShadow = false;
      for (const m of [o.material].flat()) {
        throughWall(m);
      }
    }
  });
}
