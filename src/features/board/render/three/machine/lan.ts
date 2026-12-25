// The LAN lead (machine3d.ts, `buildRoomCords`): fixed at the router's port, its plug lies on the desk and goes into the network jack on the
// case's rear panel, the board's or a network card's. On the studio's wall its router end is in the router's first LAN jack.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { routerSolids } from '../roomwall';
import { routerTier } from '../studiowall3d';
import { hangPts } from '../wires3d';
import { netVisible, nth } from './keys';
import { addRig, pieceOf } from './rigs';
import type { Env, Jack, MachineParts, Outside, Seat } from './types';
import { boardJackAt, jacksOf } from './lan-jacks';
import { routerEnd, plugFor, leadOf } from './lan-ends';

/** The LAN lead, if it stands and the network shows (the room), or on the studio's wall. */
export function* lanLead(m: MachineParts, o: Outside): Generator<void> {
  const { s, w } = o;
  if (!o.has('lan') || !(w || (netVisible(s) && m.inRoom))) {
    return;
  }
  const lead = leadOf(s),
    { look } = lead;
  const jacks = jacksOf(o);
  // (no jack at all, a board without one and no card: the plug waits at the board's place, and nothing takes it)
  const picked = s.net?.port.kind === 'nic' ? jacks.find((j) => j.port === s.net?.port.deviceId) : undefined,
    now: Jack = picked ?? jacks[0] ?? { port: 'board', kind: 'rj45', at: boardJackAt() };
  const fits = JSON.stringify([lead, now.kind, routerTier(s.net?.router?.id), o.w?.plan.router.lan]),
    fixed = pieceOf(m, { id: 'router end', from: fits }, () => routerEnd(o, lead, now)),
    g = tag(new Group().add(fixed.root), 'cable.lan'),
    from = nth(fixed.strands ?? [], 0);
  const seat: Seat = { at: now.at, axis: [-1, 0, 0] },
    env: Env = o.stage ?? {
      planes: o.room.planes,
      solids: [...o.room.solids, ...routerSolids(routerTier(s.net?.router?.id))],
    },
    // (a patch lead holds its bends wide: it leaves each boot straight for four of its radius)
    hang = { slack: 1.1, extra: 600, stiff: 0.6, n: 30, lead: look.r * 4 },
    plug = plugFor(lead, seat);
  addRig(
    m,
    {
      id: 'lan',
      name: 'the network port',
      target: 'io',
      look,
      env,
      fixed: [from],
      model: plug(now),
      fits,
      seat,
      canSeat: true,
      engage: 380,
      port: now.port,
      alts: jacks.filter((j) => j !== now).map((j) => ({ port: j.port, at: j.at, model: plug(j) })),
      seated: (ex) => [hangPts(from, nth(ex, 0), { ...hang, look, env })],
      deck: o.deck,
      n: hang.n,
      stiff: hang.stiff,
      lead: hang.lead,
    },
    { g, seated: o.on('lan') },
  );
  m.wires.add(g);
  yield;
}
