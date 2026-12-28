// The city's buildings, built by a worker while the page starts its renderer and builds the streets (`docs/render/load.md`): 0.4 s of the page's thread, 1.2 s
// on a busy computer. The boot asks for them first of all (`startMassing`), and `OutsideView.make` takes them (`EarlyMass`).
import { endWorker } from '@/core/render/three/endworker';
import type * as citybuildTypes from './citybuild';
import type * as detailTypes from './detail';
import { seenPlan } from './seen';
import type * as signlightTypes from './signlight';
import { unpackRings } from './towers/masspack';
import type * as masspackTypes from './towers/masspack';
import { massSteps } from './towers/rings';
import type * as ringsTypes from './towers/rings';

/** The buildings, and the signs that light a wall. */
interface Built {
  rings: ringsTypes.MassRing[];
  washes: signlightTypes.SignWash[];
}

let asked: { detail: detailTypes.CityDetail; built: Promise<Built | null> } | null = null;

/** The worker's answer; null when it fails. Its worker has done its work then. */
const answerOf = async (detail: detailTypes.CityDetail): Promise<Built | null> =>
  new Promise((resolve) => {
    const w = new Worker(new URL('towers/massjob.worker.ts', import.meta.url), { type: 'module' }),
      end = (built: Built | null): void => {
        endWorker(w);
        resolve(built);
      };
    w.addEventListener('message', ({ data: { rings, washes } }: MessageEvent<masspackTypes.PackedMass>) => {
      end({ rings: unpackRings(rings), washes });
    });
    for (const failure of ['error', 'messageerror']) {
      w.addEventListener(failure, () => {
        end(null);
      });
    }
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- `Worker.postMessage` has no target origin; the rule means `window.postMessage`
    w.postMessage(detail);
  });

/** Starts building the buildings of `detail` (`massDetail`). Nothing without `Worker`. */
export function startMassing(detail: detailTypes.CityDetail): void {
  if (typeof Worker !== 'undefined') {
    asked = { detail, built: answerOf(detail) };
  }
}

/** The buildings that were asked for, once. Null: none of this `detail` were. */
function take(detail: detailTypes.CityDetail): Promise<Built | null> | null {
  const was = asked;
  asked = null;
  return was?.detail === detail ? was.built : null;
}

/** The buildings of a city that is built a step at a time (`OutsideView.make`): the worker's, or built here in slices, a turn between for the textures to load. */
export class EarlyMass {
  /** The plan, and the buildings once `whole` has ended. */
  readonly mass: citybuildTypes.Massing = { ...seenPlan(), washes: [], rings: [] };
  private readonly coming: Promise<Built | null> | null;

  constructor(
    private readonly detail: detailTypes.CityDetail,
    private readonly turn: () => Promise<void>,
  ) {
    this.coming = take(detail);
  }

  private async build(): Promise<void> {
    const { blocks, washes, seen, rings } = this.mass,
      run = massSteps(blocks, washes, { detail: this.detail, seen });
    let step = run.next();
    while (step.done !== true) {
      // oxlint-disable-next-line no-await-in-loop -- a turn for the page between two slices, in order
      await this.turn();
      step = run.next();
    }
    rings.push(...step.value);
  }

  /** Builds them here, unless a worker does. */
  async start(): Promise<void> {
    if (!this.coming) {
      await this.build();
    }
  }

  /** Resolves when they are whole. A worker that failed: they are built here. */
  async whole(): Promise<void> {
    if (!this.coming || this.mass.rings.length > 0) {
      return;
    }
    const built = await this.coming;
    if (built) {
      this.mass.rings.push(...built.rings);
      this.mass.washes.push(...built.washes);
    } else {
      await this.build();
    }
  }
}
