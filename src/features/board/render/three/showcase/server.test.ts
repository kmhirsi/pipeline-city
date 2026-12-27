// A server's parts alone, for the shop's tiles (showcase/server.ts): each kind that the PC's builders cannot make has a model of a real size. No WebGL.
import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import type * as three from 'three';
import { must } from '@/core/render/must';
import { builtinTheme } from '@/core/render/theme';
import { SERVER_SPECS } from '@/features/board/sim/specs';
import { mm } from '../rack/plan';
import { quietCanvas } from '../testutil';
import { buildShowcaseModel, loadServerParts } from '../showcase';
import { serverBoardShowcase, serverShowcase } from './server';

quietCanvas();

/** Its size in mm, the longest side first. */
const sizeOf = (o: three.Object3D | null): number[] => {
  const v = new Box3().setFromObject(must(o, 'a model')).getSize(new Vector3());
  return [v.x, v.y, v.z].map((n) => n / mm(1)).toSorted((a, b) => b - a);
};
const build = (id: string): three.Object3D | null =>
  serverShowcase(
    must(
      SERVER_SPECS.find((s) => s.id === id),
      id,
    ),
    builtinTheme(),
  );

describe('the parts of a server alone', () => {
  it.each([
    // (it leans to the viewer)
    ['cpus3', 55, 90],
    ['heats3', 90, 160],
    ['fan80c', 75, 120],
    ['psus3', 200, 400],
    ['nvmes1', 90, 190],
  ])('builds %s at its own size', (id, least, most) => {
    const [long = 0] = sizeOf(build(id));
    expect(long).toBeGreaterThan(least);
    expect(long).toBeLessThan(most);
  });

  it('leaves the sticks and the cards to the builders of the PC', () => {
    expect(build('rams1')).toBeNull();
    expect(build('nics1')).toBeNull();
  });

  it('builds a server board and no other', () => {
    expect(serverBoardShowcase(1)).toBeNull();
    const [long = 0] = sizeOf(serverBoardShowcase(5));
    expect(long).toBeGreaterThan(250);
  });

  it('comes to the showcase on demand: null before its chunk is there', async () => {
    expect(buildShowcaseModel('psus1')).toBeNull();
    expect(buildShowcaseModel('board5')).toBeNull();
    await loadServerParts();
    expect(buildShowcaseModel('psus1')).not.toBeNull();
    expect(buildShowcaseModel('board5')).not.toBeNull();
  });
});
