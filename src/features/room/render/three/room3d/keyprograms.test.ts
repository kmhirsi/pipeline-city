import type { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { materialsOf } from '@/core/render/three/nodes';
import { keyModel } from '../usbkey/model';
import { envelope } from './envelope';
import { keyPrograms } from './keyprograms';

/** What tells one program from another in these models: the material's kind, its sides and if it blends. */
function looks(root: Object3D): Set<string> {
  const out = new Set<string>();
  root.traverse((o) => {
    for (const m of materialsOf(o)) {
      out.add([m.type, m.side, m.transparent].join(' '));
    }
  });
  return out;
}

describe('the programs of the keys in the air', () => {
  it('holds a mesh for each look of a key and of a letter, and draws none', () => {
    const kept = keyPrograms(),
      had = looks(kept);
    expect(kept.visible).toBe(false);
    for (const model of [keyModel({ form: 'wood', kind: 'log', no: 3 }), envelope().env]) {
      expect(had).toStrictEqual(new Set([...had, ...looks(model)]));
    }
  });
});
