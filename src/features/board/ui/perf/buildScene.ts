// Build my PC's stage for the Performance overlay (`perfScene.ts`).
import type { RefObject } from 'preact';
import { clearance } from '@/core/ui/kit/clearance';
import type { Rect } from '@/core/ui/place';
import type * as buildmode3d from '../../render/three/buildmode3d';
import { placedBoxes, remNow } from '../status/useFollow';
import { devicesOf } from './perfBoxes';
import type { PerfScene } from './perfScene';

/** The panels that cover the stage. */
const PANELS = '.bld-back, .bld-read, .bld-bin, .bld-inst.open, .bld-lens, .bld-dock, .bld-foot';
/** The panels are measured at most this often (ms): on every frame they would lay the page out on every frame. */
const MEASURE_MS = 250;

function freeOf(root: HTMLElement | null): Rect {
  const { innerWidth: right, innerHeight: bottom } = globalThis,
    panels = [...(root?.querySelectorAll(PANELS) ?? [])].map((p) => p.getBoundingClientRect());
  const c = clearance({ left: 0, top: 0, right, bottom }, panels, remNow() / 2);
  return { x: c.left, y: c.top, w: right - c.left - c.right, h: bottom - c.top - c.bottom };
}

/** The shut inspector: a tab in the middle of an edge, with room above and below it. */
const tabsOf = (root: HTMLElement | null): Rect[] =>
  [...(root?.querySelectorAll('.bld-inst.closed > .bld-mtog') ?? [])].map((p) => {
    const r = p.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

export function sceneOf(stage: buildmode3d.BuildStage, root: RefObject<HTMLElement | null>): PerfScene {
  let free: Rect = { x: 0, y: 0, w: 1, h: 1 },
    blocked: Rect[] = [],
    at = -Infinity;
  return {
    room: false,
    moved: () => [stage.viewRev.value, stage.status.value.rev],
    atRoom: () => false,
    boxOf: (id) => stage.boxOf(id),
    rectOf: (box) => stage.rectOf(box),
    free: () => {
      if (performance.now() - at > MEASURE_MS) {
        at = performance.now();
        free = freeOf(root.current);
        blocked = tabsOf(root.current);
      }
      return free;
    },
    // (and the marks of the alerts)
    blocked: () => [...blocked, ...placedBoxes.values()],
    closer: (it) => {
      const [id] = devicesOf(it);
      if (id !== undefined) {
        stage.focusDevice(id);
      }
    },
  };
}
