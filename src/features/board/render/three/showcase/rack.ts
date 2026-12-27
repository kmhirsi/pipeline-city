/* oxlint-disable import/max-dependencies -- a dev view that joins a rack, its gear and its player */
// Dev only: the server rack in the preview (`?preview=rack|open|server|inside|rear` in the page's address: the Gallery and the shop's 3D view show it for every
// part). `&rack=full`: the full rack's server; `&play=lid`: a movement over and over, or `service` for the whole work; `&overlay=power|heat|air|activity`; `&work=0.8`.
// No list of the game names it: the shop has its own pictures (docs/render/rack.md).
import { Group } from 'three';
import type * as threeTypes from 'three';
import { GEAR_VIEWS } from '../rack/gear/preview';
import { PAIR_GEAR } from '../rack/gearlist';
import { RACKS } from '../rack/plan';
import { Player, isPlaying } from '../rack/player';
import { CARDS } from '../rack/plays';
import type * as posesTypes from '../rack/poses';
import { Rack } from '../rack/rack';
import { runningState } from '../rack/state';
import type * as stateTypes from '../rack/state';
import { builtinTheme } from '@/core/render/theme';
import type * as themeTypes from '@/core/render/theme';
import { centred, withArt } from './stand';

type Build = (specId: string) => threeTypes.Object3D | null;

const OVERLAYS = ['power', 'heat', 'air', 'activity'] as const;
const VIEWS: Partial<Record<string, { alone: boolean; pose: Partial<posesTypes.ServerPose>; turn?: boolean }>> = {
  rack: { alone: false, pose: {} },
  open: { alone: false, pose: { slide: 1, lid: 1 } },
  server: { alone: true, pose: {} },
  inside: { alone: true, pose: { lid: 1 } },
  rear: { alone: true, pose: {}, turn: true },
};

/** What the page's address asks for. */
function asked(): { view: string; kind: keyof typeof RACKS; play: string; state: stateTypes.ServerState } {
  const q = new URLSearchParams(location.search),
    work = Number(q.get('work') ?? 0.6);
  return {
    view: q.get('preview') ?? '',
    kind: q.get('rack') === 'full' ? 'full' : 'half',
    play: q.get('play') ?? '',
    state: { ...runningState(work), overlay: OVERLAYS.find((o) => o === q.get('overlay')) ?? 'none' },
  };
}

/** The rack, or its upper server alone, live: the viewer calls its `frame` before each picture. */
function live(T: themeTypes.Theme): threeTypes.Object3D {
  const { view, kind, play, state } = asked(),
    { alone = false, pose = {}, turn = false } = VIEWS[view] ?? {};
  return withArt((art) => {
    const cards = CARDS[kind],
      rack = new Rack(RACKS[kind], PAIR_GEAR, [{ cards }, { cards, near: { art, T } }]),
      { root } = (alone && !isPlaying(play) ? rack.servers[1] : null) ?? rack,
      player = isPlaying(play) ? new Player(rack, { name: play, k: 1, chassis: RACKS[kind].chassis }) : null;
    let last = performance.now();
    rack.pose(1, pose);
    rack.show(0, runningState());
    rack.show(1, state);
    if (root !== rack.root) {
      root.position.set(0, 0, 0);
      root.removeFromParent();
    }
    root.rotation.y = turn ? Math.PI : 0;
    root.userData['frame'] = (cam: threeTypes.PerspectiveCamera, H: number) => {
      const now = performance.now(),
        dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      player?.frame(dt);
      rack.frame(dt);
      rack.see(cam, H);
    };
    // (the art's own hooks go on the group: a node has one of each)
    return new Group().add(root);
  });
}

/** The builder the preview takes: the rack's when the page asks for it (`?preview=`), else `build`. */
export function previewed(build: Build): Build {
  const { view } = asked(),
    gear = GEAR_VIEWS[view];
  if (gear) {
    return () => centred(gear());
  }
  return VIEWS[view] ? () => centred(live(builtinTheme())) : build;
}
