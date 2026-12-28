// The case's power button live (controls.ts): its cap goes in and comes back when the machine is switched, and its lights come on and go out over a
// moment. The machine's frame steps it (`machine/frame.ts`), so it works the same in the game and in Build my PC.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { contact } from '@/app/audio/contacts';

/** How long the cap goes in, how long it comes back, and how long a light takes from dark to full (s). */
const DOWN_S = 0.06,
  BACK_S = 0.12,
  LIGHT_S = 0.2;
/** A light's full glow. */
export const LED_FULL = 1.5;

/** What the lights show: the machine runs, it has an error. */
export interface PowerState {
  /** The switch: a change of it is a press. */
  powered: boolean;
  on: boolean;
  err: boolean;
}

/** How far the cap is in (0 to 1) at `t` seconds after the press: down fast to a stop, back with an ease at both ends. */
export function capDepth(t: number): number {
  if (t < DOWN_S) {
    const u = Math.max(0, t) / DOWN_S;
    return 1 - (1 - u) ** 2;
  }
  const u = Math.min(1, (t - DOWN_S) / BACK_S);
  return 1 - u * u * (3 - 2 * u);
}

/** `v` a step of `dt` seconds nearer to its goal. */
const toward = (v: number, goal: number, dt: number): number => {
  const step = dt / LIGHT_S;
  return v + Math.max(-step, Math.min(step, goal - v));
};

export class PowerButton {
  /** The part that moves: the kinds put their cap in it. */
  readonly cap = new Group();
  /** How far the cap goes in (units). */
  travel = 16;
  /** How lit the `on` and the `err` lights are, 0 to 1. */
  on = 0;
  err = 0;
  private t = Infinity;
  private was: boolean | null = null;

  constructor(private readonly leds: { on: threeTypes.MeshStandardMaterial; err: threeTypes.MeshStandardMaterial }) {}

  /** A finger on the button (also when the machine refuses to start). A press that still plays goes on. */
  press(): void {
    if (this.t >= DOWN_S + BACK_S) {
      this.t = 0;
      contact({ what: 'button', at: 'press' });
    }
  }

  /** A step of `dt` seconds. The first one sets the lights as they are: a case built while the machine runs does not light up again. */
  step(s: PowerState, dt: number): void {
    const first = this.was === null;
    if (!first && this.was !== s.powered) {
      this.press();
    }
    this.was = s.powered;
    this.on = first ? Number(s.on) : toward(this.on, Number(s.on), dt);
    this.err = first ? Number(s.err) : toward(this.err, Number(s.err), dt);
    this.leds.on.emissiveIntensity = LED_FULL * this.on;
    this.leds.err.emissiveIntensity = LED_FULL * this.err;
    this.t += dt;
    this.cap.position.y = -this.travel * capDepth(this.t);
    this.moving = this.t < DOWN_S + BACK_S || this.on !== Number(s.on) || this.err !== Number(s.err);
  }

  /** Something of it moved in the last step and is not at rest yet. */
  moving = false;
}
