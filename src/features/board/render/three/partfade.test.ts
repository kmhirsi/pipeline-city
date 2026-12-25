import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial } from 'three';
import { fadeTree } from '@/core/render/three/artlod';
import { PartFade } from './partfade';
import { motionFor, motionKinds, motionSeconds, solidAt } from './buildmotion';

function assert_is_solid_at_the_seat_gone_at_the_far_end_out_and(): void {
  for (const kind of motionKinds()) {
    const m = motionFor(kind),
      T = motionSeconds(m);
    expect(solidAt(m, 0, 'out')).toBe(1);
    expect(solidAt(m, T, 'in')).toBe(1);
    if (kind === 'side') {
      continue;
    } // (a hold alone: nothing travels)
    expect(solidAt(m, T, 'out')).toBeCloseTo(0, 6);
    expect(solidAt(m, 0, 'in')).toBeCloseTo(0, 6);
    expect(solidAt(m, T * 0.75, 'out')).toBe(1); // (only the last moment fades)
    expect(solidAt(m, T - 0.16, 'out')).toBe(1);
  }
}

describe('a part fades as it leaves and as it comes', () => {
  it('fades its own copies: a part that shares a material with another leaves the other solid', () => {
    const shared = new MeshStandardMaterial(),
      geo = new BoxGeometry();
    const part = new Group(),
      other = new Mesh(geo, shared),
      a = new Mesh(geo, shared),
      b = new Mesh(geo, shared);
    part.add(a, b);
    const f = new PartFade([part]);
    expect(a.material).not.toBe(shared);
    expect(a.material).toBe(b.material); // (one copy per material, shared inside the part)
    f.set(0.4);
    expect(a.material.opacity).toBeCloseTo(0.4, 6);
    expect(a.material.transparent).toBe(true);
    expect(a.material.depthWrite).toBe(true);
    expect(shared.opacity).toBe(1);
    expect(shared.transparent).toBe(false);
    expect(other.material).toBe(shared);
    f.end();
    expect(a.material).toBe(shared);
    expect(b.material).toBe(shared);
  });

  it('keeps the shader patches of the material it copies', () => {
    const m = new MeshStandardMaterial();
    m.onBeforeCompile = () => {
      /* no-op */
    };
    m.customProgramCacheKey = () => 'patched';
    m.defines = { DECODE: '' };
    const mesh = new Mesh(new BoxGeometry(), m),
      f = new PartFade([mesh]);
    expect(mesh.material.customProgramCacheKey()).toBe('patched');
    expect(mesh.material.defines).toStrictEqual({ DECODE: '' });
    // oxlint-disable-next-line typescript/unbound-method -- the test compares the hook's identity, it never calls it
    expect(mesh.material.onBeforeCompile).toBe(m.onBeforeCompile);
    f.end();
  });

  it('draws the depth of its solid meshes first while it is see-through, and only then', () => {
    const solid = new Mesh(new BoxGeometry(), new MeshStandardMaterial()),
      glass = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ transparent: true, depthWrite: false })),
      screws = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 4),
      f = new PartFade([new Group().add(solid, glass, screws)]);
    f.set(1);
    expect(solid.children).toHaveLength(0);
    f.set(0.5);
    const [ghost] = solid.children;
    expect(ghost).toMatchObject({
      visible: true,
      material: { colorWrite: false, depthWrite: true, transparent: true },
    });
    expect(ghost).toHaveProperty('geometry', solid.geometry);
    expect(ghost?.renderOrder).toBeLessThan(solid.renderOrder);
    expect(glass.children).toHaveLength(0);
    expect(screws.children[0]).toMatchObject({ count: 4, instanceMatrix: screws.instanceMatrix });
    f.set(1);
    expect(ghost?.visible).toBe(false);
    expect(solid.renderOrder).toBe(0);
    f.end();
    expect(solid.children).toHaveLength(0);
  });

  it('takes in a mesh that comes while the part is see-through (art that bakes late), and gives it back at the end', () => {
    const mat = new MeshStandardMaterial(),
      part = new Group().add(new Mesh(new BoxGeometry(), new MeshStandardMaterial())),
      late = new Mesh(new BoxGeometry(), mat),
      f = new PartFade([part]);
    f.set(0.2);
    part.add(late);
    expect(late.material.opacity).toBeCloseTo(0.2, 6); // (at once: the frame it comes in draws it)
    f.set(0.6);
    expect(late.material.opacity).toBeCloseTo(0.6, 6);
    expect(late.children).toHaveLength(1);
    expect(f.size).toBe(2);
    f.set(1);
    expect(late.renderOrder).toBe(0);
    f.end();
    expect(late.material).toBe(mat);
    expect(late.children).toHaveLength(0);
  });

  it("follows the zoom's reveal and the state look of the materials it copies: nothing jumps as it starts or ends", () => {
    const m = new MeshStandardMaterial(),
      lid = new Mesh(new BoxGeometry(), m);
    fadeTree(lid, 0.4);
    const f = new PartFade([lid]);
    f.set(1);
    expect(lid.material.opacity).toBeCloseTo(0.4, 6);
    expect(lid.material.depthWrite).toBe(false);
    f.set(0.5);
    expect(lid.material.opacity).toBeCloseTo(0.2, 6);
    // (the zoom shows less of it on the way: the two fades multiply)
    fadeTree(lid, 0.1);
    f.set(0.5);
    expect(lid.material.opacity).toBeCloseTo(0.05, 6);
    f.set(0);
    f.set(1);
    expect(lid.material.opacity).toBeCloseTo(0.1, 6);
    m.color.setRGB(0.2, 0.3, 0.4);
    m.emissiveIntensity = 0.7;
    f.set(1);
    expect(lid.material.color.equals(m.color)).toBe(true);
    expect(lid.material.emissiveIntensity).toBe(0.7);
    f.end();
    expect(lid.material).toBe(m);
  });

  it('fades a sheet with cut holes like the rest of the part: its cut goes down with it', () => {
    const m = new MeshStandardMaterial({ alphaTest: 0.5, alphaToCoverage: true }),
      sheet = new Mesh(new BoxGeometry(), m),
      f = new PartFade([sheet]);
    f.set(0.4);
    expect(sheet.material.alphaTest).toBeCloseTo(0.2, 6);
    expect(sheet.material.alphaToCoverage).toBe(false);
    f.set(0);
    expect(sheet.material.alphaTest).toBeGreaterThan(0);
    f.set(1);
    expect(sheet.material).toMatchObject({ alphaTest: 0.5, alphaToCoverage: true });
  });

  it('takes its shadow away halfway, and gives back what cast one', () => {
    const casts = new Mesh(new BoxGeometry(), new MeshStandardMaterial()),
      none = casts.clone();
    casts.castShadow = true;
    const f = new PartFade([casts, none]);
    f.set(0.6);
    expect([casts.castShadow, none.castShadow]).toStrictEqual([true, false]);
    f.set(0.4);
    expect([casts.castShadow, none.castShadow]).toStrictEqual([false, false]);
    f.end();
    expect([casts.castShadow, none.castShadow]).toStrictEqual([true, false]);
  });

  it('keeps the shadow of what shades its own inside to the end', () => {
    const casts = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    casts.castShadow = true;
    const f = new PartFade([casts], 0);
    f.set(0);
    expect(casts.castShadow).toBe(true);
    f.end();
  });

  it('is solid at the seat, gone at the far end out, and comes in from nothing', () => {
    expect.hasAssertions();
    assert_is_solid_at_the_seat_gone_at_the_far_end_out_and();
  });
});
