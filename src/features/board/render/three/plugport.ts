// The port that takes the held plug, for its outline (plughand3d.ts). A cable whose socket is on a whole panel (the rear I/O) or on a card has no
// object of its own to outline there: an unseen plate as big as the plug stands on the socket's mouth instead.
import { Box3, BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { must } from '@/core/render/must';
import { seeThrough, tag, unseen } from '@/core/render/three/pick';
import type * as handTypes from './plughandtypes';

/** The plate's id in the scene. */
export const PORT_ID = 'plug.port';
/** What a plug's rig may name that is more than its socket: the rear I/O panel, the wall's plate of three sockets, a card by its device id. */
const WHOLE = /^(?:io$|socket$|dev)/u;
/** The plate's thickness. */
const THICK = 24;

const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;

/** The box of the held plug as it stands in its rig's seat. */
function seatedBox(l: handTypes.Live): Box3 {
  const inner = must(l.plug.parent, 'plug parent'),
    box = new Box3(),
    one = new Box3();
  l.pivot.updateWorldMatrix(true, true);
  const back = new Matrix4().copy(inner.matrixWorld).invert();
  l.plug.traverse((o) => {
    if (isMesh(o)) {
      const { geometry, matrixWorld } = o;
      geometry.computeBoundingBox();
      one.copy(must(geometry.boundingBox, 'plug box')).applyMatrix4(matrixWorld).applyMatrix4(back);
      box.union(one);
    }
  });
  return box;
}

/** Stand the plate on the mouth of the socket the plug lines up with now. */
function place(port: Mesh, l: handTypes.Live): void {
  const { rig, seat } = l,
    box = seatedBox(l),
    size = box.getSize(new Vector3()),
    mid = box.getCenter(new Vector3());
  for (const j of [0, 1, 2] as const) {
    const along = Math.abs(seat.axis[j]) > 0.5;
    port.scale.setComponent(j, along ? THICK : Math.max(1, size.getComponent(j)));
    port.position.setComponent(j, along ? seat.at[j] : mid.getComponent(j) + seat.at[j] - rig.seat.at[j]);
  }
}

/** Take the plate away. */
function dropPort(h: handTypes.HandState): void {
  if (h.port) {
    h.port.removeFromParent();
    h.port.geometry.dispose();
    h.port = null;
  }
}

const NONE = new MeshBasicMaterial();

/** An unseen plate, that no pointer meets. */
function plate(): Mesh {
  const box = new Mesh(new BoxGeometry(1, 1, 1), NONE);
  return tag(seeThrough(unseen(box)), PORT_ID);
}

/** Does the player hold a plug whose socket is only a place on a bigger thing, or a header that has no id (a fan's, the case's)? */
const marks = (h: handTypes.HandState, l: handTypes.Live): boolean =>
  l.phase === 'held' && l.rig.canSeat && !h.auto && (l.rig.target === null || WHOLE.test(l.rig.target));

/** While a plug is held, its port's plate stands on the machine (built again with it); else there is none. */
export function markPort(h: handTypes.HandState): void {
  const l = h.live,
    root: threeTypes.Object3D | undefined = h.host.machine()?.root;
  if (!l || !root || !marks(h, l)) {
    dropPort(h);
    return;
  }
  h.port ??= plate();
  if (h.port.parent !== root) {
    root.add(h.port);
  } else if (h.port.userData['mouth'] === l.seat.at) {
    return;
  }
  h.port.userData['mouth'] = l.seat.at;
  place(h.port, l);
}
