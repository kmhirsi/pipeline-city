// The frames in the rack's network switch, for its overlay (docs/render/rack.md "The overlays"): each comes in at a port, waits in that port's queue, crosses the chip
// when its way out is free, and leaves at another port. Pure and steady: the same steps give the same picture. A few frames stand for the many of a real link.

/** Traffic from a port to a port; `rate`: the frames a second that the overlay shows. */
export interface Flow {
  from: number;
  to: number;
  rate: number;
}
export type Stage = 'in' | 'queue' | 'cross' | 'out';
export interface Frame {
  from: number;
  to: number;
  stage: Stage;
  /** How far through its stage (0 to 1); not used in the queue. */
  u: number;
  /** Its place in the queue, which it nears as the ones before it leave (0: the head). */
  place: number;
}

/** The seconds of a stage in the picture, how many frames a queue holds, and how fast it moves up (places a second). */
const SECONDS = { in: 1.3, cross: 0.7, out: 1.3 } as const;
export const QUEUE_SLOTS = 6;
const UP = 7,
  STEP = 1 / 30;

/** A frame that has only just left the chip toward `to`. */
const late = (f: Frame, to: number): boolean => f.stage === 'out' && f.to === to && f.u < 0.12;

/** Moves a frame on through its stage, and into the next one. */
function go(f: Frame, dt: number): void {
  const { stage } = f;
  if (stage === 'queue') {
    return;
  }
  f.u += dt / SECONDS[stage];
  if (f.u < 1) {
    return;
  }
  if (stage === 'in') {
    Object.assign(f, { stage: 'queue', u: 0, place: QUEUE_SLOTS });
  } else if (stage === 'cross') {
    Object.assign(f, { stage: 'out', u: 0 });
  }
}

export class FrameTraffic {
  frames: Frame[] = [];
  /** What each flow owes: a frame starts at 1. */
  private readonly owed: number[];

  constructor(private readonly flows: readonly Flow[]) {
    // (they start one after the other, not all at once)
    this.owed = flows.map((_, k) => 1 - ((k * 0.37) % 1));
  }

  /** The frames of a port that are on their way in, or wait. */
  private held(port: number): number {
    return this.frames.filter((f) => f.from === port && (f.stage === 'in' || f.stage === 'queue')).length;
  }

  /** The frames that wait in a port's queue, the head first. */
  queueOf(port: number): Frame[] {
    return this.frames.filter((f) => f.from === port && f.stage === 'queue');
  }

  /** `dt` seconds go by. */
  step(dt: number): void {
    for (let left = Math.min(dt, 0.5); left > 1e-6; left -= STEP) {
      this.tick(Math.min(STEP, left));
    }
  }

  private tick(dt: number): void {
    for (const [k, { from, to, rate }] of this.flows.entries()) {
      this.owed[k] = Math.min(1, (this.owed[k] ?? 0) + rate * dt);
      // (a full queue takes no more: the sender waits)
      if ((this.owed[k] ?? 0) >= 1 && this.held(from) < QUEUE_SLOTS && !this.near(from)) {
        this.owed[k] = 0;
        this.frames.push({ from, to, stage: 'in', u: 0, place: 0 });
      }
    }
    for (const f of this.frames) {
      if (f.stage === 'queue') {
        const ahead = this.queueOf(f.from).indexOf(f);
        f.place = Math.max(ahead, f.place - UP * dt);
        if (ahead === 0 && f.place < 0.01 && this.free(f)) {
          Object.assign(f, { stage: 'cross', u: 0 });
        }
      } else {
        go(f, dt);
      }
    }
    this.frames = this.frames.filter((f) => f.stage !== 'out' || f.u < 1);
  }

  /** A frame has only just started at this port: the next one keeps off it. */
  private near(port: number): boolean {
    return this.frames.some((f) => f.from === port && f.stage === 'in' && f.u < 0.14);
  }

  /** The way over the chip to a port, and out of it, takes one frame at a time. */
  private free({ from, to }: Frame): boolean {
    return !this.frames.some((f) => (f.stage === 'cross' && (f.to === to || f.from === from)) || late(f, to));
  }
}

/** The flows of a switch with these busy ports: each talks with the port that leads out of the rack. */
export function flowsOf(ports: readonly { up: boolean; busy: number }[], uplink: number): Flow[] {
  return ports.flatMap(({ up, busy }, p) =>
    up && busy > 0 && p !== uplink && ports[uplink]?.up === true
      ? [
          { from: p, to: uplink, rate: 0.25 + busy },
          { from: uplink, to: p, rate: 0.15 + busy * 0.5 },
        ]
      : [],
  );
}
