import * as sim from '@/core/sim';
import type { EngineConfig } from './config';
import * as inorder from './inorder';
import * as ooo from './ooo';
import { UnpipelinedEngine } from './unpipelined';
import { unreachable } from '../must';

export * from './view';
export * from './viewooo';
export type { EngineConfig } from './config';
export { type PipelineEngine } from './contract';
export { UnpipelinedEngine } from './unpipelined';
export { InOrderEngine, type InOrderSettings } from './inorder';
export { OooEngine } from './ooo';

/** Build an engine; attach it with `machine.attach(createEngine(cfg), program)`. */
export function createEngine(cfg: EngineConfig): sim.Engine {
  switch (cfg.kind) {
    case 'ref': {
      return new sim.RefEngine();
    }
    case 'unpipelined': {
      return new UnpipelinedEngine(cfg);
    }
    case 'inorder': {
      return new inorder.InOrderEngine(cfg);
    }
    case 'inorder2': {
      return new inorder.InOrderEngine({ ...cfg, width: 2 });
    }
    case 'ooo': {
      return new ooo.OooEngine(cfg);
    }
    default: {
      return unreachable(cfg, 'engine');
    }
  }
}
