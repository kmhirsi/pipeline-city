// Every lead of a rack as data (docs/render/rack.md "The gear"). Pure: the cables' models and the tests read it.
import { PANEL_JACK_Y, jackX } from '../patchpanel';
import { feedLeads } from './feedleads';
import { oneOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import type * as leadTypes from './lead';
import { patchLeads } from './patchleads';
import { dataLeads, powerLeads } from './rearleads';
import { uplink } from './uplink';

/** The leads of a rack as data, tidy: the servers' leads end in the panel's jacks nearest over their ports. */
export function leadsOf(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const panel = oneOf(plan, 'panel'),
    n = serversOf(plan).length * 3,
    // (the switch's ports are west of its middle: a few leads take the jacks over them; many go through the rings of the cable bar, and start with the jacks that
    // share a gap between two rings with their ports)
    first = n > 12 ? 2 : 3,
    at = panel ? { foot: seatOf(panel), jackX, jackY: PANEL_JACK_Y, first } : null;
  return [
    ...powerLeads(plan),
    ...feedLeads(plan),
    ...(at ? dataLeads(plan, { foot: at.foot, jackX: (k) => jackX(first + k) }) : []),
    ...(at ? patchLeads(plan, at) : []),
    ...(at ? uplink(plan, at) : []),
  ];
}
