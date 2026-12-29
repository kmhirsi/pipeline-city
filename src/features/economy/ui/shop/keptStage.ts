// The 3D viewer of a showcase. The shop keeps its one when it closes: a new one is a new WebGL context, its programs and its room reflections, some 100 ms at each
// opening. The Gallery drops its own: it is a stage of the main menu, and its context goes with it (PERF12, `disposeRenderContext`).
import type { Object3D } from 'three';
import { effective } from '@/app/graphics';
import type { Viewer } from '@/core/render/three/viewer';

type Mount = (host: HTMLElement) => Viewer;

/** A viewer on its host, for one showcase. */
export interface Stage {
  viewer: Viewer;
  /** Puts the part on the stage. False: it has no model. `drawn` runs once the picture shows it. */
  show: (id: string, build: ((id: string) => Object3D | null) | null, drawn: () => void) => boolean;
  /** The showcase closes. */
  leave: () => void;
}

interface Kept {
  /** The viewer's own host: it moves from one opening of the shop to the next. */
  box: HTMLElement;
  viewer: Viewer;
  /** What its context was made for: the multisampling is fixed at its creation. */
  smooth: boolean;
  /** The part on it, drawn. */
  part: string | null;
}

let kept: Kept | null = null;

const smoothNow = (): boolean => effective.peek().msaa > 0;

/** The shop's viewer: the kept one, or a new one. It is nobody's while a showcase has it. */
function take(mount: Mount, host: HTMLElement): Kept {
  const was = kept;
  kept = null;
  if (was?.smooth === smoothNow()) {
    host.append(was.box);
    was.viewer.rest(false);
    was.viewer.reset();
    return was;
  }
  was?.viewer.dispose();
  const box = document.createElement('div');
  box.className = 'showcase-box';
  host.append(box);
  return { box, viewer: mount(box), smooth: smoothNow(), part: null };
}

/** Back from a showcase that closes. */
function keep(k: Kept): void {
  k.box.remove();
  if (kept) {
    k.viewer.dispose();
    return;
  }
  k.viewer.rest(true);
  kept = k;
}

/** Puts a viewer on `host`; `keeps`: the shop's, which is kept for the next opening. */
export function mountStage(mount: Mount, host: HTMLElement, keeps: boolean): Stage {
  const k = keeps ? take(mount, host) : { box: host, viewer: mount(host), smooth: smoothNow(), part: null },
    { viewer } = k;
  return {
    viewer,
    show: (id, build, drawn) => {
      if (k.part === id) {
        drawn();
        return true;
      }
      const model = build?.(id) ?? null;
      k.part = null;
      viewer.setObject(model, () => {
        k.part = id;
        drawn();
      });
      return model !== null;
    },
    leave: () => {
      if (keeps) {
        keep(k);
      } else {
        viewer.dispose();
      }
    },
  };
}
