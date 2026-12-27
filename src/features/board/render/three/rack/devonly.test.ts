// The rack is a model only: no code of the game reaches it but the two dev views, each behind `import.meta.env.DEV` (docs/render/rack.md).
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const users = (pattern: RegExp): string[] =>
  Object.entries(sources)
    .filter(([path, text]) => !path.includes('/rack/') && !path.endsWith('.test.ts') && pattern.test(text))
    .map(([path]) => path.split('/').at(-1) ?? path)
    .toSorted();

describe('the rack stays out of the game', () => {
  it('only the two dev files import the model', () => {
    expect(users(/from '\.\.\/rack\//u)).toStrictEqual(['devrack.ts', 'rack.ts']);
    expect(users(/three\/rack\//u)).toStrictEqual([]);
  });

  it('those files load on demand, after the DEV gate', () => {
    expect(users(/import\('\.\/devrack'\)/u)).toStrictEqual(['devhook.ts']);
    expect(users(/import\('@\/features\/board\/render\/three\/showcase\/rack'\)/u)).toStrictEqual(['Showcase.tsx']);
    const [hook = '', shop = ''] = ['devhook.ts', 'Showcase.tsx'].map(
      (f) => Object.entries(sources).find(([path]) => path.endsWith(`/${f}`))?.[1],
    );
    expect(hook.indexOf('if (import.meta.env.DEV) {')).toBeLessThan(hook.indexOf("import('./devrack')"));
    expect(hook).toContain('if (import.meta.env.DEV) {');
    expect(shop).toMatch(/if \(import\.meta\.env\.DEV\) \{[^}]*\{ previewed \} = await import/u);
  });
});
