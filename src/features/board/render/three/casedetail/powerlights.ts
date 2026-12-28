// The two lights of a power button, alone: for a PC that draws from afar (`far/husk.ts`), and how a light comes on and goes out (`powerbutton.ts`).

/** How long a light takes from dark to full (s). */
const LIGHT_S = 0.2;

/** `v` a step of `dt` seconds nearer to its goal. */
export const toward = (v: number, goal: number, dt: number): number => {
  const step = dt / LIGHT_S;
  return v + Math.max(-step, Math.min(step, goal - v));
};

/** They go on from where `from` has them. */
export class PowerLights {
  on: number;
  err: number;

  constructor(from: { on: number; err: number } | null | undefined) {
    this.on = from?.on ?? 0;
    this.err = from?.err ?? 0;
  }

  step(s: { on: boolean; err: boolean }, dt: number): void {
    this.on = toward(this.on, Number(s.on), dt);
    this.err = toward(this.err, Number(s.err), dt);
  }
}
