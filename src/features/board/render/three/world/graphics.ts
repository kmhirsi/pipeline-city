/* oxlint-disable import/max-dependencies -- the settings reach every part of the world */
// The graphics settings (app/graphics.ts) in the 3D world (board3d.ts): the detail, the passes, the lights, Low's materials, the live layers,
// the particles and the textures' filtering.
import { effect } from '@preact/signals';
import { effective, isLow, tierRecord } from '@/app/graphics';
import { setLowDetail } from '@/core/render/three/detail';
import { anisotropy, refilter } from '@/core/render/three/geometry';
import { LIVE_LEVELS } from '../chips3d';
import { cheap, uncheap } from './build';
import { PARTICLE_LEVELS } from './consts';
import { machinesOf } from './pcs';
import { rebuild } from './rebuild';
import type { Core } from './world';
import type { Graphics } from './types';

/** The room's and the machines' lights, and Low's cheaper materials: on for the room and the machines, off (originals back) when the tier leaves Low. */
const applyLooks = (c: Core, g: Graphics): void => {
  const { room, next, cheaps } = c.held,
    machines = [...machinesOf(c.held), ...(next ? [next.m] : [])];
  room?.setShadows(g.shadows);
  room?.setLights(g.lights, g.lightShadows > 0);
  if (room) {
    for (const m of machines) {
      m.setLights(room.liveLights);
    }
  } // (the cap counts the machine's RGB too)
  if (isLow(g)) {
    for (const r of [room?.root, ...machines.map((m) => m.root)]) {
      if (r) {
        cheap(c, r);
      }
    }
  } else {
    // (`uncheap` deletes the root it is given: a map's walk goes on past the entry it deletes)
    for (const root of cheaps.keys()) {
      uncheap(c, root);
    }
  }
  for (const ch of cheaps.values()) {
    ch.sync();
  } // (the tier's program-level state; the live values need none)
};

const applyGraphics = (c: Core, g: Graphics): void => {
  const { stage, held, live } = c;
  // Low's coarser parts: crossing the Low line builds the room and the machine again (`machineKey` carries it). The player's own choice only: a step that the
  // watch of slow frames takes in a game would hold the page for seconds. The parts then stay as they are until the next visit.
  if (tierRecord.peek().mode !== 'auto' && setLowDetail(isLow(g))) {
    rebuild(c);
  }
  // (not the pixels drawn: a new size clears the canvas, which shows its last picture until the new programs link; `drawStep` sets them)
  stage.post.applyLook(g);
  applyLooks(c, g);
  // (a shadow map more or less makes every lit program again: the frame links them before it draws)
  held.warmed = false;
  if (held.build) {
    rebuild(c); // (a new board or case on its way was built for the old settings: it shows at once)
  }
  stage.shadows.reset();
  const level = LIVE_LEVELS[g.live] ?? LIVE_LEVELS[2];
  live.boardLive.level = level;
  for (const chips of [live.chips, ...held.others.map((pc) => pc.chips)]) {
    if (chips) {
      chips.live = level;
    }
  }
  live.fx.density = PARTICLE_LEVELS[g.particles] ?? 1;
  if (g.filtering !== anisotropy()) {
    refilter(stage.scene, g.filtering);
  }
  stage.demand.ask();
};

/** The settings as they are, and each change of them. */
export function followGraphics(c: Core): void {
  const { stage } = c;
  stage.post.fit(effective.peek().scale, { renderer: stage.renderer, w: stage.W, h: stage.H });
  effect(() => {
    applyGraphics(c, effective.value);
  });
}
