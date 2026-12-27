// What turns in a server (docs/render/rack.md): its fans, which run up and down as the PC's do, and the small fans of its supplies and its cards.
import { FanMotor } from '@/core/render/fanmotor';
import type * as hotswapTypes from './hotswap';
import type * as insideTypes from './inside';
import { COUNTS } from './poses';
import type * as stateTypes from './state';

/** The fans at full speed (radians a second). */
const SPIN = 38;
/** The second rotor of a module, which turns against the first: a little slower. */
const COUNTER = 0.86;

export class Spins {
  private readonly motors = Array.from({ length: COUNTS.fan }, () => new FanMotor());

  /** `dt` seconds of the game go by in a server in the state `s`. */
  step(
    dt: number,
    s: stateTypes.ServerState,
    { inside, supplies }: { inside: insideTypes.Inside | null; supplies: hotswapTypes.HotSwap['supplies'] },
  ): void {
    for (const [k, m] of this.motors.entries()) {
      const f = s.fans[k],
        speed = m.step(dt, s.power === 'on' && f?.failed === false ? f.speed * SPIN : 0),
        [front, back] = inside?.parts.fan[k]?.rotors ?? [];
      if (front) {
        front.rotation.z -= speed * dt;
      }
      if (back) {
        back.rotation.z += speed * COUNTER * dt;
      }
    }
    for (const [k, supply] of supplies.entries()) {
      if (supply && s.supplies[k]?.live === true) {
        supply.rotor.rotation.z -= SPIN * 0.7 * dt;
      }
    }
    if (s.power === 'on') {
      for (const { rotor } of inside?.parts.riser.cards.flatMap((c) => c?.spins ?? []) ?? []) {
        rotor.rotation.z -= SPIN * 0.6 * dt;
      }
    }
  }
}
