/* oxlint-disable import/max-dependencies -- a dev view that joins the room, the racks and a server's player */
// Dev only: the server racks stood in the room, to judge them there (docs/render/rack.md). `?rack` in the page's address (`=full`, `=both`; else the half one;
// `&play=lid`), or `__board.rack({...})`.
import { Box3, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { POWER_VEIL } from '@/core/render/three/powerscale';
import type { SnapClimate } from '@/features/site/sim/snapTypes';
import type { PlaceId } from '@/worker/game/site/places';
import { RACK_HOME } from '@/worker/game/site/racks';
import type { Snapshot } from '@/worker/protocol';
import { makeVeil } from '../air/ribbons';
import { FULL_GEAR, HALF_GEAR } from '../rack/gearlist';
import type * as gearTypes from '../rack/gearlist';
import { RACKS } from '../rack/plan';
import { Player, isPlaying } from '../rack/player';
import { CARDS } from '../rack/plays';
import { shutPose } from '../rack/poses';
import type * as posesTypes from '../rack/poses';
import { runningState } from '../rack/state';
import type * as stateTypes from '../rack/state';
import { askRacks } from './racks';
import type * as racksTypes from './racks';
import type * as rackstandTypes from './rackstand';
import type { World } from './world';

export { sheet } from '../rack/sheet';

type Kind = rackstandTypes.RackRow['kind'];
/** Which racks stand (`stand`), and on one of them (`rack`) which server is out (from the foot up), how far (0 to 1), its lid off. */
export interface RackPose {
  /** `game`: the racks of the game that runs stay, one of their servers is posed. A list: a rack at each of these places (`worker/game/site/places.ts`). */
  stand?: Kind | 'both' | 'game' | readonly (readonly [place: PlaceId, kind: Kind])[];
  cooler?: boolean;
  half?: readonly gearTypes.Gear[];
  full?: readonly gearTypes.Gear[];
  rack?: rackstandTypes.RackId;
  server?: number;
  out?: number;
  lid?: boolean;
  /** That half rack rolls out from its place (1), or back in (0). */
  roll?: number;
  /** The parts of that server (`rack/poses.ts`), over `out` and `lid`. */
  pose?: Partial<posesTypes.ServerPose>;
  /** A movement to play over and over (`rack/plays.ts`), or `service`: the whole work on a processor. */
  play?: string;
  /** What that server shows, and how hard it works (0 to 1). */
  overlay?: stateTypes.ServerState['overlay'];
  work?: number;
  /** That server's snapshot, asked for on each picture: its processors at work. */
  feed?: () => Snapshot | null;
}

/** The room's air with the split unit at half its work. */
const COOLED: SnapClimate = {
  airC: 25,
  outsideC: 20,
  heatW: 3200,
  heldW: 1450,
  normalC: 25,
  warmingW: 0,
  perMinuteC: 0,
  settlesC: 25,
  airCon: {
    model: 'aircon1',
    name: 'Split air conditioner',
    on: true,
    live: true,
    targetC: 25,
    circuit: 'room',
    coolingW: 1750,
    drawW: 493,
    maxW: 3500,
    gain: 3.55,
  },
};

/** What a dev view adds to the racks: a movement that plays, an overlay's veil. */
let player: Player | null = null,
  veil: threeTypes.Mesh | null = null,
  runs = false,
  last = 0;

/** Each frame: the movement goes on. */
function tick(w: World): void {
  const now = performance.now() / 1000;
  if (player) {
    player.frame(Math.min(0.1, now - last));
    w.stage.shadows.reset();
    w.stage.demand.ask();
  }
  last = now;
  requestAnimationFrame(() => {
    tick(w);
  });
}

/** That server's pose, its movement, its state and its overlay (the veil is the view's, not the rack's). */
function setServer(w: World, { id, kind, rack }: rackstandTypes.Standing, pose: RackPose): void {
  const { server = 1, out = 0, lid = false, play = '', overlay = 'none', work } = pose;
  rack.pose(server, { ...shutPose(), slide: out, lid: Number(lid), ...pose.pose });
  player = isPlaying(play) ? new Player(rack, { name: play, k: server, chassis: RACKS[kind].chassis }) : null;
  if (work !== undefined || overlay !== 'none' || veil) {
    rack.show(server, { ...runningState(work), overlay });
    // (the game's beat leaves it so, `showWork`)
    w.held.racks.nowKeys.set(`${id} ${server}`, 'dev');
  }
  veil?.removeFromParent();
  veil = overlay === 'none' ? null : makeVeil(overlay === 'power' ? POWER_VEIL : undefined);
  if (veil) {
    w.stage.scene.add(veil);
  }
}

/** A rack of each kind that is asked for, at the place of the first of its kind, or those of the list; the ids are as the game gives them. */
function rowsOf({ stand = 'half', half = HALF_GEAR, full = FULL_GEAR }: RackPose): rackstandTypes.RackRow[] {
  const kinds: readonly Kind[] = stand === 'both' ? ['half', 'full'] : [stand === 'full' ? 'full' : 'half'],
    at = typeof stand === 'string' ? kinds.map((kind) => [RACK_HOME[kind], kind] as const) : stand,
    first = (kind: Kind): number => at.findIndex(([, k]) => k === kind);
  let next = 3;
  return at.map(([place, kind], i) => {
    const id: rackstandTypes.RackId = first(kind) === i ? kind : `rack${next}`;
    next += Number(id !== kind);
    return { id, kind, place, gear: kind === 'half' ? half : full };
  });
}

/** The racks that stand, and the server at work. */
function listsOf(w: World, pose: RackPose, rack: rackstandTypes.RackId): racksTypes.RackLists {
  const { stand = 'half', feed, server: k = 1 } = pose;
  return {
    racks: rowsOf(pose),
    cooler: pose.cooler ?? stand !== 'half',
    cards: (kind) => CARDS[kind],
    ...(feed && {
      live: () => {
        const server = w.held.racks.stands.get(rack)?.rack.servers[k];
        return server ? { server, s: feed() } : null;
      },
    }),
  };
}

/** Stands the racks in the room, or poses them again (`null`: they go). Returns the size of the posed one in the room. */
export async function standRack(
  w: World,
  pose: RackPose | null = {},
): Promise<{ w: number; h: number; d: number } | null> {
  if (pose === null) {
    player = null;
    w.held.aircon.dev = null;
    await askRacks(w, { racks: [] });
    return null;
  }
  const { stand = 'half', rack = stand === 'half' ? 'half' : 'full' } = pose;
  if (!runs) {
    runs = true;
    tick(w);
  }
  if (stand !== 'game') {
    const lists = listsOf(w, pose, rack);
    w.held.aircon.dev = lists.cooler === true ? COOLED : null;
    await askRacks(w, lists);
  }
  const posed = w.held.racks.stands.get(rack);
  if (!posed) {
    return null;
  }
  setServer(w, posed, pose);
  Object.assign(posed.roll, { to: pose.roll ?? 0, rear: pose.roll === 1 });
  w.stage.shadows.reset();
  w.stage.demand.ask();
  const size = new Box3().setFromObject(posed.rack.root).getSize(new Vector3());
  return { w: size.x, h: size.y, d: size.z };
}

/** The page's address asks for a rack (`?rack`): it stands once the room does. */
export function rackByAddress(w: World): void {
  const q = new URLSearchParams(location.search),
    asked = q.get('rack');
  if (asked === null) {
    return;
  }
  const wait = setInterval(() => {
    if (w.held.room && w.held.machine) {
      clearInterval(wait);
      void standRack(w, { stand: asked === 'full' || asked === 'both' ? asked : 'half', play: q.get('play') ?? '' });
    }
  }, 500);
}
