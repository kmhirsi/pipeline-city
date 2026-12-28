// The rack's models are a chunk of their own: the game loads it when it first has a rack (`world/racks.ts`), the dev views behind `import.meta.env.DEV`
// (docs/render/rack.md).
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const users = (pattern: RegExp): string[] =>
  Object.entries(sources)
    .filter(
      ([path, text]) =>
        !path.includes('/rack/') &&
        !path.includes('/three/aircon/') &&
        !path.endsWith('.test.ts') &&
        pattern.test(text),
    )
    .map(([path]) => path.split('/').at(-1) ?? path)
    .toSorted();

describe('the rack costs nothing until it stands', () => {
  it('only the chunk the game loads on demand, its plain lists and the two dev files import from the model', () => {
    expect(users(/^import (?!type).*from '\.\.\/rack\//mu)).toStrictEqual([
      'devrack.ts',
      'rack.ts',
      'rackhands.ts',
      'racklife.ts',
      'rackmodels.ts',
      'server.ts',
      'site.ts',
      'store.ts',
    ]);
    // (the far PCs' store runs a job a little a frame, as the rack does: `budget.ts` has no model in it)
    expect(users(/^import \{ runFor \} from '\.\.\/rack\/budget'/mu)).toStrictEqual(['store.ts']);
    // (the game's list needs a chassis' measures: `plan.ts` is numbers)
    expect(users(/^import \{ CHASSIS \} from '\.\.\/rack\/plan'/mu)).toStrictEqual(['server.ts', 'site.ts']);
    expect(users(/^import (?!type|\{ CHASSIS \} from).*from '\.\.\/rack\//mu)).not.toContain('site.ts');
    expect(users(/three\/rack\//u)).toStrictEqual([]);
    // (`placehand.ts`: a rack in the hand comes before the first rack that stands)
    expect(users(/import\('\.\/rackmodels'\)/u)).toStrictEqual(['placehand.ts', 'racks.ts']);
    expect(users(/^import (?!type).*from '.*\/rackmodels'/mu)).toStrictEqual([]);
  });

  it('the air conditioner, which is built from the same pieces, loads on demand too', () => {
    expect(users(/import\('@\/features\/site\/render\/three\/aircon\/aircon'\)/u)).toStrictEqual(['aircon.ts']);
    // (`look.ts` is numbers)
    expect(users(/^import (?!type).*from '.*\/three\/aircon\/(?!look')/mu)).toStrictEqual([]);
  });

  it('the pictures of the parts of a server load on demand', () => {
    expect(users(/import\('\.\/showcase\/server'\)/u)).toStrictEqual(['showcase.ts']);
    expect(users(/^import (?!type).*from '.*\/showcase\/server'/mu)).toStrictEqual([]);
  });

  it('the dev files load on demand, after the DEV gate', () => {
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
