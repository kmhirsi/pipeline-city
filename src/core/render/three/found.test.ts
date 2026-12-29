import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { Finds } from './found';
import * as pick from './pick';

const thing = (id: string): Group => {
  const o = new Group();
  o.userData['id'] = id;
  return o;
};
/** A room and a machine, and a part of the machine. */
const world = () => {
  const room = new Group(),
    machine = new Group(),
    part = thing('cpu0');
  machine.add(part);
  return { room, machine, part, roots: [room, machine], finds: new Finds() };
};

describe('Finds', () => {
  it('finds the first object with the id, and searches once while the find is fresh', () => {
    const { roots, part, finds } = world(),
      search = vi.spyOn(pick, 'findById');
    expect(finds.find(roots, 'cpu0', 1000)).toBe(part);
    const once = search.mock.calls.length;
    expect(finds.find(roots, 'cpu0', 1200)).toBe(part);
    expect(search).toHaveBeenCalledTimes(once);
    search.mockRestore();
  });

  it('searches again once the part has left, lost its id or its root', () => {
    const { room, machine, part, roots, finds } = world(),
      next = thing('cpu0');
    finds.find(roots, 'cpu0', 0);
    machine.remove(part);
    expect(finds.find(roots, 'cpu0', 1)).toBeNull();
    machine.add(next);
    expect(finds.find(roots, 'cpu0', 2)).toBe(next);
    delete next.userData['id'];
    expect(finds.find(roots, 'cpu0', 3)).toBeNull();
    next.userData['id'] = 'cpu0';
    finds.find(roots, 'cpu0', 4);
    expect(finds.find([room], 'cpu0', 5)).toBeNull();
  });

  it('finds what came to stand first in the tree a moment later', () => {
    const { room, part, roots, finds } = world(),
      first = thing('cpu0');
    finds.find(roots, 'cpu0', 0);
    room.add(first);
    expect(finds.find(roots, 'cpu0', 100)).toBe(part);
    expect(finds.find(roots, 'cpu0', 300)).toBe(first);
  });

  it('lets go of the old finds', () => {
    const { machine, roots, finds } = world(),
      ids = Array.from({ length: 250 }, (_, i) => `p${i}`);
    machine.add(...ids.map((id) => thing(id)));
    const all = ids.map((id, i) => finds.find(roots, id, i * 10));
    expect(all).toStrictEqual(machine.children.slice(1));
  });
});
