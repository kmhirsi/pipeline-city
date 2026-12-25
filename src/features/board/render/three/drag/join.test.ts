// A shelf part goes in from where the player let go of it (`join.ts`), in the motion that the game and Build my PC share.
import { beforeEach, describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { startMotion, stepMotion } from '../partmotion';
import { JOIN_S, dropDrop, dropWaits, offerDrop } from './join';

/** A part of the kind `tpm` at its seat at (500, 0, 0), and the machine it is on. */
function part(): { root: Group; o: Mesh } {
  const root = new Group(),
    o = new Mesh(new BoxGeometry(100, 100, 100), new MeshBasicMaterial());
  o.position.set(500, 0, 0);
  root.add(o);
  return { root, o };
}

beforeEach(() => {
  dropDrop();
});

describe('a part let go over its socket', () => {
  it('starts at the drop point, joins its own way in, and ends at its seat', () => {
    const { root, o } = part(),
      at = new Vector3(900, 300, 2000);
    offerDrop('tpm0', at);
    const a = startMotion(root, [o], { kind: 'tpm', dir: 'in', slot: 'tpm0' });
    expect(o.position.distanceTo(at)).toBeLessThan(1e-6);
    expect(dropWaits()).toBe(false);
    const plain = part(),
      b = startMotion(plain.root, [plain.o], { kind: 'tpm', dir: 'in', slot: 'tpm0' });
    stepMotion(a, JOIN_S);
    stepMotion(b, JOIN_S);
    expect(o.position.distanceTo(plain.o.position)).toBeLessThan(1e-6);
    stepMotion(a, 10);
    expect(o.position.toArray()).toStrictEqual([500, 0, 0]);
  });

  it('is left for the motion of its own socket, on its way in', () => {
    const { root, o } = part();
    offerDrop('tpm0', new Vector3(900, 300, 2000));
    startMotion(root, [o], { kind: 'tpm', dir: 'in', slot: 'dimm0' });
    startMotion(root, [o], { kind: 'tpm', dir: 'out', slot: 'tpm0' });
    expect(dropWaits()).toBe(true);
  });
});
