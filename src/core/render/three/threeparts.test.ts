import { REVISION } from 'three';
import type * as threeTypes from 'three';
import { describe, expect, it } from 'vitest';
import { onPrograms } from './threeparts';
import type * as partTypes from './threeparts';

/** A renderer with only the list of its programs. */
const rendererWith = (programs: unknown[] | null): threeTypes.WebGLRenderer =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the part the code reads
  ({ info: { programs } }) as unknown as threeTypes.WebGLRenderer;

describe('the parts of three the frame cuts read', () => {
  it('were read against this three: read the files `threeparts.ts` names again before you change the number', () => {
    expect(REVISION).toBe('187');
  });

  it('hears once of each program, at the first use of its uniforms', () => {
    const programs: unknown[] = [],
      heard: partTypes.Program[] = [],
      uniforms: partTypes.Uniforms = { seq: [], map: {} };
    const program = { program: {}, getUniforms: () => uniforms, getAttributes: () => ({}) };
    onPrograms(rendererWith(programs), (p, u) => {
      expect(u).toBe(uniforms);
      heard.push(p);
    });
    programs.push(program);
    expect([...programs]).toStrictEqual([program]);
    expect(heard).toStrictEqual([]);
    program.getUniforms();
    program.getUniforms();
    expect(heard).toStrictEqual([program]);
  });

  it('says so when the renderer has no such list', () => {
    expect(() => {
      onPrograms(rendererWith(null), () => {
        // not called
      });
    }).toThrow('list of its programs');
  });
});
