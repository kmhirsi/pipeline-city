// The sound of each contact on the screen (`contacts.ts`): which cue a part, a plug, the side panel, a key or a letter plays at which moment. Pure.
import type { Contact } from './contacts';
import type { CueId } from './mixTokens';
import { rackSound } from './rackCues';

type PartContact = Extract<Contact, { what: 'part' }>;
/** A cue, or a cue that starts so many seconds after the contact. */
type Sound = CueId | readonly [CueId, number];
type PartSounds = Partial<Record<PartContact['at'], Sound>>;

/** What a contact plays, or null. */
export interface ContactCue {
  id: CueId;
  delayS: number;
}

/** A part held by screws: `off` as it lifts, `seat` as it lands. */
const screwed = (off: CueId, seat: CueId): PartSounds => ({ free: 'screw_out', off, seat, fix: 'screw_in' });

const FAN = screwed('part_lift', 'part_set'),
  HEAVY = screwed('metal_lift', 'metal_set'),
  // (the slot's latch clicks as the card goes home, a moment before the bracket's screw)
  CARD: PartSounds = { ...screwed('slot_out', 'card_in'), fix: ['screw_in', 0.1] },
  PINNED: PartSounds = { free: 'latch_open', off: 'part_lift', seat: 'part_set', fix: 'latch_shut' };

/** By the motion's kind (`motion/table.ts`). One that is not here is silent: the hand on a cable tells its own contacts. */
const PARTS: Record<string, PartSounds> = {
  ram: { free: 'latch_open', off: 'slot_out', seat: 'slot_in', shut: 'latch_shut' },
  cpu: { free: 'lever_open', off: 'part_lift', seat: 'cpu_set', fix: 'lever_shut' },
  cooler: HEAVY,
  pump: HEAVY,
  // (the compression rings, then the ends over their fittings)
  hoses: screwed('plug_mains_out', 'plug_mains_in'),
  gpu: CARD,
  npu: CARD,
  nic: CARD,
  storage: screwed('slot_out', 'slot_in'),
  tray: { free: 'latch_open', off: 'drive_out', seat: 'drive_in', shut: 'plug_small_in' },
  tpm: { off: 'plug_small_out', seat: 'plug_small_in' },
  helper: { off: 'slot_out', seat: 'slot_in' },
  'vrm-sink': PINNED,
  'vrm-sink-under': PINNED,
  'ram-sink': PINNED,
  shroud: screwed('panel_open', 'panel_shut'),
  psu: HEAVY,
  fan: FAN,
  'fan-sink': FAN,
  'fan-sink-east': FAN,
  'fan-sink-under': FAN,
  'fan-front': FAN,
  'fan-top': FAN,
  'fan-rear': FAN,
  'fan-rad': FAN,
  radiator: HEAVY,
  'radiator-front': HEAVY,
  assembly: HEAVY,
  'assembly-front': HEAVY,
  display: { free: 'button_press', off: 'part_lift', seat: 'part_set', fix: ['button_press', 0.1] },
  board: screwed('part_lift', 'board_set'),
  case: { off: 'metal_lift', seat: 'case_set' },
};

type PlugKind = 'power' | 'small' | 'lan' | 'video' | 'mains';

/**
 * The plug a cable ends in, by the cable's id (`cableList.ts`): the supply's big latched ones, the cords at the back, else a small header's.
 * The cords and the network leads of a rack are `cord:<which>` and `lead:<which>`.
 */
function plugOf(cable: string): PlugKind {
  if (/^(?:atx|cpu|pcie\d*)$/u.test(cable)) {
    return 'power';
  }
  if (/^(?:cord|lead):/u.test(cable)) {
    return cable.startsWith('cord') ? 'mains' : 'lan';
  }
  const cords: Record<string, PlugKind> = { lan: 'lan', video: 'video', pcmains: 'mains' };
  return cords[cable] ?? 'small';
}

function plugSound({ cable, at }: Extract<Contact, { what: 'plug' }>): CueId {
  if (at === 'lie') {
    return 'plug_drop';
  }
  return at === 'run' ? 'cable_run' : `plug_${plugOf(cable)}_${at}`;
}

/** The two cases with a glass door; the others have a steel panel. */
const GLASS: ReadonlySet<string> = new Set(['gamer', 'show']);

function panelSound({ kind, at }: Extract<Contact, { what: 'panel' }>): CueId | null {
  if (GLASS.has(kind)) {
    const glass: Partial<Record<typeof at, CueId>> = { free: 'glass_open', home: 'glass_shut' };
    return glass[at] ?? null;
  }
  if (at === 'free') {
    return kind === 'oem' ? 'screw_out' : 'latch_open';
  }
  const steel: Record<Exclude<typeof at, 'free'>, CueId> = { off: 'panel_open', home: 'panel_shut', fix: 'screw_in' };
  return steel[at];
}

const KEYS: Record<Extract<Contact, { what: 'key' }>['at'], CueId> = {
  take: 'key_take',
  lie: 'key_lie',
  in: 'key_plug',
};

const SMALL: Record<Extract<Contact, { what: 'letter' | 'button' }>['at'], CueId> = {
  open: 'letter_open',
  shut: 'letter_shut',
  press: 'button_press',
};

function soundOf(c: Contact): Sound | null {
  if (c.what === 'part') {
    return PARTS[c.kind]?.[c.at] ?? null;
  }
  if (c.what === 'plug') {
    return plugSound(c);
  }
  if (c.what === 'panel') {
    return panelSound(c);
  }
  if (c.what === 'server' || c.what === 'rack') {
    return rackSound(c);
  }
  return c.what === 'key' ? KEYS[c.at] : SMALL[c.at];
}

/** The cue a contact plays, or null when it is silent. */
export function cueForContact(c: Contact): ContactCue | null {
  const s = soundOf(c);
  if (s === null) {
    return null;
  }
  return typeof s === 'string' ? { id: s, delayS: 0 } : { id: s[0], delayS: s[1] };
}

/** The motion kinds that have sounds (the test holds them against the motion table). */
export const soundedParts = (): string[] => Object.keys(PARTS);
