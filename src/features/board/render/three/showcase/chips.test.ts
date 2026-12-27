// The tile of a card (`PartHooks.open`, tools/stills.mjs). No WebGL.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { readyPart } from '@/core/render/three/viewstudio';
import { buildShowcaseModel } from '../showcase';
import { quietCanvas } from '../testutil';

quietCanvas();

/** The parts of a model that open for its tile. */
const opens = (id: string): number =>
  readyPart(must(buildShowcaseModel(id), id)).filter((hook) => hook.open !== undefined).length;

describe('the tile of a card', () => {
  it.each(['gpu1', 'gpu2', 'gpu3', 'npu1', 'npu2'])('shows %s with its cooler on', (id) => {
    expect(opens(id)).toBe(0);
  });

  it('shows the parts of a network card', () => {
    expect(opens('nic1')).toBe(1);
  });
});
