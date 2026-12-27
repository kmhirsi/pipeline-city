// The sound of each contact on a server of a rack and on the rack itself (`contacts.ts`; the marks: `rack/touches.ts`). Pure.
import type { RackContact, ServerContact } from './contacts';
import type { CueId } from './mixTokens';

/** By the step of `rack/poses.ts`. A stick and a card report as the PC's own parts. */
const SERVER: Record<string, Partial<Record<ServerContact['at'], CueId>>> = {
  slide: {
    free: 'screw_out',
    off: 'rail_out',
    stop: 'rail_latch',
    back: 'rail_latch',
    run: 'rail_in',
    seat: 'server_home',
    fix: 'screw_in',
  },
  arm: { free: 'latch_open', fix: 'latch_shut' },
  lid: { free: 'lever_open', off: 'lid_off', seat: 'lid_on', fix: 'lever_shut' },
  guide: { off: 'shroud_off', seat: 'shroud_on' },
  riser: { free: 'latch_open', off: 'slot_out', seat: 'card_in', fix: 'latch_shut' },
  heatsink: { free: 'screw_out', off: 'metal_lift', seat: 'metal_set', fix: 'screw_in' },
  plate: { free: 'screw_out', off: 'lever_open', seat: 'lever_shut', fix: 'screw_in' },
  cpu: { free: 'latch_open', off: 'part_lift', seat: 'cpu_set' },
  fan: { free: 'latch_open', off: 'fan_out', seat: 'fan_in', fix: 'latch_shut' },
  // (the caddy's own sound begins with its lever, the supply's ends with its latch)
  caddy: { off: 'caddy_out', seat: 'caddy_in', fix: 'latch_shut' },
  psu: { free: 'latch_open', off: 'supply_out', seat: 'supply_in' },
};

const RACK: Record<RackContact['at'], CueId> = { roll: 'rack_roll', stand: 'rack_stop' };

export const rackSound = (c: ServerContact | RackContact): CueId | null =>
  c.what === 'rack' ? RACK[c.at] : (SERVER[c.step]?.[c.at] ?? null);
