import { describe, expect, it } from 'vitest';

const files = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const makes = ([file, text]: [string, string]): boolean =>
  !file.includes('.test.') && text.includes('new WebGLRenderer(');

describe('the game renderer', () => {
  it('is made in one place: a renderer without the lights buffers draws with no light', () => {
    const makers = Object.entries(files)
      .filter((f) => makes(f))
      .map(([f]) => f);
    expect(makers).toStrictEqual(['/src/core/render/three/litrenderer.ts']);
  });
});
