// What a far PC takes from the machine that stands, all in one task (docs/render/farpc.md): its meshes, their looks while it runs, its glass and its sheet of light.
import { Matrix4 } from 'three';
import type * as threeTypes from 'three';
import type { Snapshot } from '@/worker/protocol';
import type { Machine3D } from '../machine3d';
import { glowPlane } from '../world/stillglow';
import { freeInks, studioOf } from './paint';
import type * as paintTypes from './paint';
import { readMachine } from './read';
import type * as readTypes from './read';
import type * as modelTypes from './model';

export interface Taking {
  reading: readTypes.Reading;
  studio: paintTypes.Studio;
  glass: modelTypes.FarParts['glass'];
  glow: modelTypes.FarParts['glow'];
}

/** Frees what was taken, when no model comes of it. */
export function freeTaking({ studio, glass, glow }: Taking): void {
  freeInks(studio);
  for (const x of [glass, glow]) {
    x?.geometry.dispose();
    x?.material.dispose();
  }
}

/** Time enough for every ease of a machine to end (s). */
const LONG = 10;

/** The PC as it runs, with no error. */
const running = (s: Snapshot): Snapshot => ({
  ...s,
  powered: true,
  power: { ...s.power, tripped: false },
  board: { ...s.board, burnt: false },
});

/** Runs `fn` while the machine shows itself running; it is as it was after. */
function whileRunning<T>(m: Machine3D, s: Snapshot, fn: () => T): T {
  const fans = m.fans.map((f) => ({ f, speed: f.speed, z: f.rotor.rotation.z }));
  m.frame(running(s), { dt: LONG });
  for (const { f, z } of fans) {
    f.rotor.rotation.z = z;
  }
  try {
    return fn();
  } finally {
    m.frame(s, { dt: LONG });
    for (const { f, speed, z } of fans) {
      f.speed = speed;
      f.rotor.rotation.z = z;
    }
    m.frame(s, { dt: 0 });
  }
}

/** The materials that go dark with the machine. */
const dimsOf = (m: Machine3D): Set<threeTypes.Material> =>
  new Set([...m.skins.values()].filter((k) => k.dims).flatMap((k) => k.mats));

/** The window in the machine's space, with a look of its own (the machine's goes with the machine). */
function glassOf(m: Machine3D, pane: threeTypes.Mesh | null): Taking['glass'] {
  const [look] = [pane?.material].flat();
  if (!pane || !look) {
    return null;
  }
  const geometry = pane.geometry
      .clone()
      .applyMatrix4(new Matrix4().copy(m.root.matrixWorld).invert().multiply(pane.matrixWorld)),
    material = look.clone();
  // (a clone has no patch of its shader)
  // oxlint-disable-next-line typescript/unbound-method -- the copy calls it as its own method
  material.onBeforeCompile = look.onBeforeCompile;
  // oxlint-disable-next-line typescript/unbound-method -- the copy calls it as its own method
  material.customProgramCacheKey = look.customProgramCacheKey;
  return { geometry, material };
}

/** Takes it all. The layout is at the machine's tiers. */
export function takeFrom(m: Machine3D, s: Snapshot): Taking {
  return whileRunning(m, s, () => {
    const reading = readMachine(m, s);
    return {
      reading,
      studio: studioOf(reading.sources, dimsOf(m)),
      glass: glassOf(m, reading.glass),
      glow: glowPlane(),
    };
  });
}
