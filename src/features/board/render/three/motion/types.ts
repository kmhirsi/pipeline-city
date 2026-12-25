// The shape of a build mode motion (buildmotion.ts).

/** A keyframe: where the part is (an offset from its seat), its turn about z (rad), the seconds to get there from the keyframe before, and what the player is told. */
export interface Key {
  at: readonly [number, number, number];
  turn?: number;
  /** How far the loop's hose ends are off their fittings (0 on, 1 free): the hoses' own channel (`LoopHoses.pose`). */
  slide?: number;
  /** How far the part tips about its west foot (rad; negative: its east end up): an M.2 stick springs up at its screw's end. */
  tilt?: number;
  /** The part stays put while a latch or a screw is worked (`Motion.press`; the fixing itself moves: `fixings.ts`). */
  hold?: boolean;
  sec: number;
  /** The words for coming out (`remove`) and for going in (`fit`) while the part moves to / from this key. */
  remove: string;
  fit: string;
}

export interface Motion {
  keys: readonly Key[];
  /** Peak tilt (rad) of a card pulled out end first (negative: its east end leads). */
  tilt?: number;
  /** How far (layout units) a hold presses the part in: a stick, a CPU. None: the part does not move while its fixings do. */
  press?: number;
  /** How far (layout units) the part dips past its seat as it lands (`settle` in partmotion.ts); 15 when it is not given. */
  dip?: number;
}
