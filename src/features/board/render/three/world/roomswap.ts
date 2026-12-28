/* oxlint-disable import/max-dependencies -- the swap puts all that a room holds in one go */
// A new room or a new machine in the old one's place (rebuild.ts): a room built now for new tiers, or what was built beside the old one
// (`shellbuild.ts`), which takes its place in one frame.
import { effective } from '@/app/graphics';
import { Room3D } from '@/features/room/render/three/room3d';
import { CASE, CASE_IN, setLayoutTier } from '../../layout/layout';
import { atDetail, cheap, install } from './build';
import type * as buildTypes from './build';
import { dropRoom } from './oldroom';
import { landed } from './partplay';
import { atDesk, deskFocused, spotOf } from './pcs';
import { placeId } from './places';
import { blocksOf } from './roomset';
import type * as shellmoveTypes from './shellmove';
import type { Core } from './world';

type At = ReturnType<typeof buildTypes.roomAt>;

/** The room the boot built a step at a time (`Room3D.make`), and the key it was built for. */
export interface Made {
  room: Room3D;
  key: string;
}

/** The layout follows the tiers `at` of the PC in focus. */
function toTiers({ held }: Core, at: At): void {
  held.at = at;
  held.oldCase = { outer: CASE, inner: CASE_IN };
  setLayoutTier(at.tier, at.caseTier);
}

/** `room` stands in the scene now: what the eye keeps out of, where the probe stands, and its shadows. */
function stand(c: Core, room: Room3D): void {
  const { held, stage } = c;
  held.room = room;
  held.blocks = blocksOf(held, room);
  stage.probe.at(...room.probeAt);
  stage.shadows.reset();
  stage.scene.add(room.root);
}

/**
 * A new room for the tiers `at` of the desk's PC (`made` stands in for it when it was built for the same key); the old one's materials go once
 * their programs have linked. The layout is at these tiers meanwhile (`atDesk`).
 */
function newRoom(c: Core, at: At, made: Made | null): Room3D {
  const { held, stage } = c;
  held.roomKey = at.key;
  dropRoom(c);
  const room = made?.room ?? new Room3D(stage.studio);
  stand(c, room);
  held.bounces = 3;
  held.probed = false;
  if (held.roomEnv) {
    // (the old room's light stands in until the new room's probe is taken: the studio's bright map showed for its first frames)
    room.setProbe(held.roomEnv.texture);
  }
  room.setShadows(effective.peek().shadows);
  room.setLights(effective.peek().lights, effective.peek().lightShadows > 0);
  cheap(c, room.root);
  held.machKey = '';
  // (the frame links the new room's programs before it draws it)
  held.warmed = false;
  return room;
}

/** The new room in the old one's place. The old one's probe is the light until the next capture: nothing but the desk stands elsewhere. */
function takeRoom(c: Core, room: Room3D): void {
  const { held, stage } = c;
  if (held.room) {
    stage.scene.remove(held.room.root);
  }
  stand(c, room);
  // (the city moves to the window that shows)
  room.window.add(room.outside.mesh);
  held.bounces = 1;
}

/** What was built beside the old machine takes its place, all in this frame: its programs have linked. */
function takeBuild(c: Core, b: shellmoveTypes.ShellBuild, at: At): void {
  const { held, live, stage } = c,
    { machine } = b;
  held.build = null;
  const old: NonNullable<typeof held.replaced> = { room: b.room ? held.room : null, machine: null, steps: 0 };
  held.replaced = old;
  toTiers(c, at);
  if (deskFocused(held)) {
    held.roomKey = at.key;
  }
  if (b.room) {
    takeRoom(c, b.room);
  }
  if (!machine) {
    return;
  }
  held.machKey = b.mk;
  b.chips.play(live.chips);
  machine.chips = live.chips;
  landed(held.moves, machine);
  install(c, machine, (m) => {
    old.machine = m;
  });
  // (every shadow map draws the new shapes on this frame: the old machine's shadows stood on the new panel until each map had its turn)
  stage.shadows.reset();
  for (const l of held.room?.casters ?? []) {
    l.shadow.needsUpdate = true;
  }
}

/** What the snapshot tells the room and the dies, whatever stands. */
export function tell(c: Core, s: ReturnType<typeof buildTypes.current>, room: Room3D | null): void {
  c.live.chips.update(s);
  atDesk(c.held, () => room?.setKeys(s?.tray ?? [], s?.plugged ?? null, spotOf(c.held)));
}

/** The room for the tiers `at`: the one that stands, the one built beside it (`build`), or one built now. */
export function roomFor(c: Core, at: At, from: { made: Made | null; build: shellmoveTypes.ShellBuild | null }): Room3D {
  const { held } = c;
  if (from.build) {
    takeBuild(c, from.build, at);
  }
  if (at.key !== held.at?.key) {
    toTiers(c, at);
  }
  // (no PC on the desk: it stays as the last one left it)
  held.desk = deskFocused(held) ? at : (held.others.find(({ id }) => placeId(id) === 'desk')?.at ?? held.desk);
  // (the room is the desk PC's, whichever has the focus)
  const desk = held.desk ? atDetail(held.desk) : at;
  return desk.key === held.roomKey && held.room ? held.room : atDesk(held, () => newRoom(c, desk, from.made));
}
