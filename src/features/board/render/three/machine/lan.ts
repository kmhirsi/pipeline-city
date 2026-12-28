// The LAN lead (machine3d.ts, `buildRoomCords`): from the router's port down the column in its clips (`roomruns.ts`); what the player moves is the end from the
// last clip on, whose plug lies on the desk and goes into the network jack on the case's rear panel, the board's or a network card's. On the studio's wall it hangs
// from the router's first LAN jack.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { routerTier } from '../studiowall3d';
import { hangPts } from '../wires3d';
import { netVisible, nth } from './keys';
import { addRig, pieceOf } from './rigs';
import type { Jack, MachineParts, Outside, Seat } from './types';
import { boardJackAt, jacksOf } from './lan-jacks';
import { plugFor, leadOf } from './lan-ends';
import { lanEnv, routerWay } from './lan-way';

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
    way = routerWay(o, lead, now),
    fixed = pieceOf(m, { id: 'router end', from: [fits, way.run] }, way.make),
    g = tag(new Group().add(fixed.root), 'cable.lan'),
    { from } = way;
  const seat: Seat = { at: now.at, axis: [-1, 0, 0] },
    env = lanEnv(o),
    // (a patch lead holds its bends wide: it leaves each boot straight for four of its radius)
    // (from the last clip the end is short: the studio's slack curled it in a loop)
    hang = { slack: 1.1, extra: w ? 600 : 100 },
    cord = { stiff: 0.6, n: 30, lead: look.r * 4 },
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
      seated: (ex) => [hangPts(from, nth(ex, 0), { ...hang, ...cord, look, env })],
      deck: o.deck,
      ...cord,
      tail: o.side?.cords.lan.tail,
      ...(way.run.length > 0 && { power: { before: way.run } }),
    },
    { g, seated: o.on('lan') },
  );
  m.wires.add(g);
  yield;
}
