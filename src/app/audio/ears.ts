// How far the eye is from what hums in the room: the racks' render code says it (`world/rackears.ts`), and the servers' fans and the air conditioner sound from there
// (`rackAmbience.ts`). As with the contacts, a report names no sound, and with no listener it does nothing.

/** Metres from the eye to each of them; null: it does not stand in the room. */
export interface Ears {
  half: number | null;
  full: number | null;
  cooler: number | null;
}

let listener: ((e: Ears) => void) | null = null;

/** One listener at a time (`initAudio`); null takes it off. */
export function hearFrom(f: ((e: Ears) => void) | null): void {
  listener = f;
}

/** The eye stands here now. */
export function earsAt(e: Ears): void {
  listener?.(e);
}
