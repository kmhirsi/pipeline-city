import type { EngineSettings } from './contract';
import type { InOrderSettings } from './inorderstate';
import type { OooSettings } from './ooosettings';

/** Which engine a machine's CPU uses. Plain data, so it can live in a save / device spec. */
export type EngineConfig =
  | { kind: 'ref' }
  | ({ kind: 'unpipelined' } & EngineSettings)
  | ({ kind: 'inorder' } & InOrderSettings)
  /** 2-wide in-order superscalar (the in-order engine with width 2). */
  | ({ kind: 'inorder2' } & Omit<InOrderSettings, 'width'>)
  | ({ kind: 'ooo' } & OooSettings);
