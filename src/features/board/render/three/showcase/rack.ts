// Dev only: the server rack in the preview (`?preview=rack|open|server|inside|rear` in the page's address: the Gallery and the shop's 3D view show it for every
// part). The game has no rack yet, so no list names it (docs/render/rack.md).
import type { Object3D } from 'three';
import { GEAR_VIEWS } from '../rack/gear/preview';
import { Rack } from '../rack/rack';
import { centred } from './stand';

type Build = (specId: string) => Object3D | null;

/** The rack, running; `open`: its upper server out on its rails, its lid off. */
function wholeRack(open: boolean): Object3D {
  const rack = new Rack();
  if (open) {
    rack.pull(1, 1, true);
  }
  rack.run(1);
  return rack.root;
}

/** One server out of its rack; `lidOff`: its inside shows. */
function oneServer(lidOff: boolean): Object3D {
  const rack = new Rack();
  rack.pull(1, 0, lidOff);
  rack.run(1);
  const { root } = rack.servers[1] ?? rack;
  root.position.set(0, 0, 0);
  root.removeFromParent();
  return root;
}

const VIEWS: Partial<Record<string, () => Object3D>> = {
  ...GEAR_VIEWS,
  rack: () => wholeRack(false),
  open: () => wholeRack(true),
  server: () => oneServer(false),
  inside: () => oneServer(true),
  rear: () => {
    const s = oneServer(false);
    s.rotation.y = Math.PI;
    return s;
  },
};

/** The builder the preview takes: the rack's when the page asks for it (`?preview=`), else `build`. */
export function previewed(build: Build): Build {
  const make = VIEWS[new URLSearchParams(location.search).get('preview') ?? ''];
  return make ? () => centred(make()) : build;
}
