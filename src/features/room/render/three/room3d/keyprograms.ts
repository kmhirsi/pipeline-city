// The programs of the keys in the air: a key and its letter are made when they set out and freed when they land, and with the last one three
// drops their shader programs, so each key linked them again as it was drawn (docs/render/load.md: 0.6 to 1.3 s, twice a key). One of each
// stands here, never drawn and never freed: their programs link with the room's own before its first picture, and stay.
import { Group } from 'three';
import { materialsOf } from '@/core/render/three/nodes';
import { seeThrough } from '@/core/render/three/pick';
import type { KeyLook } from '../usbkey/kinds';
import { keyModel } from '../usbkey/model';
import { envelope } from './envelope';

const ANY: KeyLook = { form: 'slim', kind: 'other', no: 0 };

/** Its materials blend, as a key's that fades (`carry.ts`): that is another program. */
function blend(g: Group): Group {
  for (const m of g.children.flatMap((o) => materialsOf(o))) {
    m.transparent = true;
  }
  return g;
}

/** A key, one that fades, and a letter: hidden, for their programs only (`startPrograms` takes the hidden meshes too). */
export function keyPrograms(): Group {
  const g = new Group();
  g.name = 'key programs';
  g.add(keyModel(ANY), blend(keyModel(ANY)), envelope().env);
  g.traverse(seeThrough);
  g.visible = false;
  return g;
}
