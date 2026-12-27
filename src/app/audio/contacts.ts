// What touches what on the screen: the render code reports it here in its own words, at the frame where it shows, and the director plays it
// (`contactCues.ts` has the sounds). A report names no sound, and with no listener it does nothing (a test, a page with no audio).

/** A part's motion (`kind`: the motion's): its latches or screws start to come undone, it leaves its seat, it lands, they are worked, they are home. */
interface PartContact {
  what: 'part';
  kind: string;
  at: 'free' | 'off' | 'seat' | 'fix' | 'shut';
}
/** A cable's plug (`cable`: its id): home in its socket, pulled free of it, come to lie after a fall; or the cable runs along its way. */
interface PlugContact {
  what: 'plug';
  cable: string;
  at: 'in' | 'out' | 'lie' | 'run';
}
/** The case's side panel (`kind`: the case's): it is let go of, it comes off the body, it meets the body again, its screws go in. */
interface PanelContact {
  what: 'panel';
  kind: string;
  at: 'free' | 'off' | 'home' | 'fix';
}
/** A client's key: a hand takes it, it lies on the desk again, it is home in the port (the snapshot tells when it leaves the port). */
interface KeyContact {
  what: 'key';
  at: 'take' | 'lie' | 'in';
}
/** The letter that brings a key or takes it away, and the case's power button. */
interface SmallContact {
  what: 'letter' | 'button';
  at: 'open' | 'shut' | 'press';
}
/**
 * A server in its rack, by the step of its movement (`rack/poses.ts`): a screw, a lever or a latch of it comes undone, it leaves its seat, it lands, a screw or a latch
 * is taken up. On its rails: they lock at their end (`stop`), they are let go of there (`back`) and it runs in (`run`).
 */
export interface ServerContact {
  what: 'server';
  step: string;
  at: 'free' | 'off' | 'seat' | 'fix' | 'stop' | 'back' | 'run';
}
/** The half rack on its castors: it starts to roll, it comes to stand. */
export interface RackContact {
  what: 'rack';
  at: 'roll' | 'stand';
}

export type Contact =
  PartContact | PlugContact | PanelContact | KeyContact | SmallContact | ServerContact | RackContact;

let listener: ((c: Contact) => void) | null = null;

/** One listener at a time (`initAudio`); null takes it off. */
export function hearContacts(f: ((c: Contact) => void) | null): void {
  listener = f;
}

/** Something on the screen touches, lets go or turns now. */
export function contact(c: Contact): void {
  listener?.(c);
}
