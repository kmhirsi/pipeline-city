// How far the eye is from what hums in the room: the racks' render code says it (`world/rackears.ts`), and the servers' fans and the air conditioner sound from there
// (`rackAmbience.ts`). As with the contacts, a report names no sound, and with no listener it does nothing.

/** Metres from the eye to each of them. `racks`: the racks that stand in the room, by their ids; null: the air conditioner does not hang there. */
export interface Ears {
  racks: Readonly<Record<string, number>>;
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
