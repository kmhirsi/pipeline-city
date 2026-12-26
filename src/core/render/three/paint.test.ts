import { describe, expect, it } from 'vitest';
import { Mesh, MeshStandardMaterial, Texture } from 'three';
import { disposeTree } from './geometry';
import { kept } from './paint';

describe('kept', () => {
  it('paints a room its sheets once, and the next room takes the same ones after the first is freed', () => {
    let painted = 0,
      freed = 0;
    const sheets = kept((name: string) => {
      painted++;
      const map = new Texture();
      map.name = name;
      map.addEventListener('dispose', () => {
        freed++;
      });
      return { map, normalMap: new Texture() };
    });
    const first = sheets('weave');
    disposeTree(new Mesh(undefined, new MeshStandardMaterial(first)));
    expect(sheets('weave')).toBe(first);
    expect([painted, freed, first.map.name]).toStrictEqual([1, 0, 'weave']);
  });

  it('keeps nothing where a sheet was not painted (no canvas)', () => {
    let painted = 0;
    const sheets = kept(() => {
      painted++;
      return { map: null };
    });
    sheets();
    sheets();
    expect(painted).toBe(2);
  });
});
