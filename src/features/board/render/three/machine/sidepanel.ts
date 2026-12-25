// The machine's side panel as it is built (case.ts): shut, in a group of its own, and ready for the zoom that opens it (door.ts).
import { Group } from 'three';
import { alwaysMoves } from '@/core/render/three/shadowcasters';
import { CASE_FRONT as FRONT } from '@/features/room/render/three/roomplan';
import { CASE_GLASS } from '../../layout/layout';
import { doorAtRest } from '../casedoor';
import type { CaseKind, CaseModel, MachineParts } from './types';
import { reveal } from './reveal';

/**
 * The side panel: it opens (casedoor.ts) from the board view in, for a drag or a tutorial target inside, or on a click on it (`toggleDoor`).
 * Returns the group it hangs in: the group goes with a case that is lifted, the panel swings in it.
 */
export function sidePanel(m: MachineParts, kind: CaseKind, cm: CaseModel): Group {
  const door = {
    ...doorAtRest(),
    kind,
    cm,
    zoom: 0,
    board: 0.13,
    zoomOpen: false,
    manual: null,
    inside: false,
    busy: false,
    shut: false,
    linger: 0,
  };
  m.door = door;
  reveal(m, { r: CASE_GLASS, z: FRONT, anywhere: true }, (z) => {
    door.zoom = z;
  });
  cm.door.name = 'case door';
  alwaysMoves(cm.door); // (the zoom swings it again and again: its first step finds the shadow maps ready)
  const hinge = new Group();
  hinge.name = 'case hinge';
  hinge.add(cm.door);
  return hinge;
}
