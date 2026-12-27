// The laser etching on the lid of a new server processor (`socket.ts`): the maker, the model, its cores, in letters that a shop's tile can show.
import type * as threeTypes from 'three';
import { drawLockup } from '@/core/render/brands';
import { mat } from '@/core/render/three/materials';
import type { CpuSpec } from '@/features/board/sim/specs';
import { tex } from '../casekit3d';

/** The part of the lid that the etching covers (mm). */
export const FACE = { w: 43, h: 56 } as const;

const INK = 'rgba(30,33,40,0.88)';

/** The etching of a model, clear where the metal is bare. */
export function lidEtch(spec: CpuSpec): threeTypes.Material {
  const cores = spec.cores ?? 1,
    [name = ''] = spec.name.split(' (');
  const map = tex(`server-lid-${spec.id}`, 1024, Math.round((1024 * FACE.h) / FACE.w), (c, w, h) => {
    const m = w * 0.06;
    c.clearRect(0, 0, w, h);
    drawLockup(c, 'axiom', { x: m, y: h * 0.12, h: w * 0.14, ink: INK, acc: null });
    c.fillStyle = INK;
    c.textBaseline = 'alphabetic';
    c.font = `700 ${Math.round(w * 0.19)}px sans-serif`;
    c.fillText(name, m, h * 0.42, w - 2 * m);
    c.font = `600 ${Math.round(w * 0.1)}px sans-serif`;
    c.fillText(`${cores} CORES`, m, h * 0.54);
    c.fillText(`${cores * (spec.threads ?? 1)} THREADS`, m, h * 0.63);
    // (the cores as squares, one row: a tier shows before its name can be read)
    const cell = (w - 2 * m) / 8;
    for (let i = 0; i < cores; i++) {
      c.fillRect(m + i * cell, h * 0.72, cell * 0.72, cell * 0.72);
    }
    c.font = `500 ${Math.round(w * 0.05)}px monospace`;
    c.fillText(spec.id.toUpperCase(), m, h * 0.92);
  });
  return mat(0xff_ff_ff, {
    map,
    transparent: true,
    depthWrite: false,
    metalness: 0.4,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
