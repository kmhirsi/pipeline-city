// Is a tutorial target in the case (frameCase.ts)? Its side panel then opens.
import { findById } from '@/core/render/three/pick';
import { real } from './anchors';
import { OUTSIDE } from './consts';
import type { Core } from './world';

/** Is `id` (a part, or the slot it fills) inside the case of the machine in focus? */
export const inCase = (c: Core, id: string): boolean => {
  const at = real(c, id),
    { machine } = c.held;
  return !OUTSIDE.has(at) && !id.startsWith('key:') && machine !== null && findById(machine.root, at) !== null;
};
