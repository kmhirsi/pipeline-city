/* oxlint-disable import/max-dependencies -- one builder per kind of part */
// Parts for the shop's showcase viewer (core/render/three/viewer.ts): a part built alone, stood upright, centred on the origin and resting on y = 0.
// The builders are the case's own (machine3d.ts): the gallery shows the very models the game and Build my PC show, in the PC's own palette. A part
// that wears 2D art bakes it with its own `ArtSet`, which the viewer runs and drops with the part; the CPU's lid fades over the die as in the case.
// A kind with no 3D model yet gives null. The parts' own showcases: `showcase/`.
import type { Object3D } from 'three';
import { builtinTheme } from '@/core/render/theme';
import type * as themeTypes from '@/core/render/theme';
import { getSpec, isServerPart } from '@/features/board/sim/specs';
import { routerTier } from './router3d';
import { boardShowcase, routerShowcase } from './showcase/board';
import { caseShowcase } from './showcase/case';
import { cardShowcase, cpuShowcase, helperShowcase, ramShowcase, tpmShowcase } from './showcase/chips';
import { coolerShowcase, fanShowcase, radiatorShowcase, sinkShowcase } from './showcase/cooling';
import { driveShowcase } from './showcase/drives';
import type * as serverTypes from './showcase/server';
import { psuShowcase } from './showcase/shelf';

const CASE_ID = /^case(?<tier>\d)$/u,
  BOARD_ID = /^board(?<tier>\d)$/u;

/** A server's own builders, a chunk of their own (docs/render/rack.md): null until `loadServerParts`. */
let server: typeof serverTypes | null = null;

/** Loads the builders of a server's own parts and boards: `buildShowcaseModel` gives null for them before. */
export async function loadServerParts(): Promise<void> {
  server ??= await import('./showcase/server');
}

/** A part whose tile shows it as it is bought, its cover on: what sets the tiers of a server's sticks and cards apart is their plates, ducts and fins. */
function closed(o: Object3D | null): Object3D | null {
  o?.traverse((n) => {
    delete n.userData['open'];
  });
  return o;
}

/** The model of a server's part: its own builder's, or the PC's builder by its `visual` for a stick and a card. */
function serverPart(spec: NonNullable<ReturnType<typeof getSpec>>, T: themeTypes.Theme): Object3D | null {
  return spec.kind === 'ram' || spec.kind === 'gpu' || spec.kind === 'npu' || spec.kind === 'nic'
    ? closed(partShowcase(spec, T))
    : (server?.serverShowcase(spec, T) ?? null);
}

/** The model of a device by its kind. */
function partShowcase(spec: NonNullable<ReturnType<typeof getSpec>>, T: themeTypes.Theme): Object3D | null {
  switch (spec.kind) {
    case 'ram': {
      return ramShowcase(spec, T);
    }
    case 'gpu':
    case 'npu': {
      return closed(cardShowcase(spec, T)); // (bare, its board has nothing on the side that the tile shows)
    }
    case 'nic': {
      return cardShowcase(spec, T);
    }
    case 'cpu': {
      return spec.maker === undefined ? cpuShowcase(spec, T) : closed(cpuShowcase(spec, T)); // (a rival maker's lid is its face)
    }
    case 'cooler': {
      return coolerShowcase(spec.visual);
    }
    case 'fan': {
      return fanShowcase(spec);
    }
    case 'storage': {
      return driveShowcase(spec, T);
    }
    case 'psu': {
      return psuShowcase(spec);
    }
    case 'radiator': {
      return radiatorShowcase(spec.visual);
    }
    case 'tpm': {
      return tpmShowcase(spec.visual, T);
    }
    case 'helper': {
      return helperShowcase(spec.visual, T);
    }
    case 'vrm-sink':
    case 'ram-sink': {
      return sinkShowcase(spec.kind, spec.visual, T);
    }
    case 'display': {
      return null; // (part of the desk: no shop, no shelf)
    }
    default: {
      return null;
    }
  }
}

/** The showcase model of a shop item, or null where there is none (a kind without a 3D builder). `T`: the PC's own palette, as the case uses. */
export function buildShowcaseModel(specId: string, T: themeTypes.Theme = builtinTheme()): Object3D | null {
  const c = CASE_ID.exec(specId);
  if (c) {
    return caseShowcase(Number(c[1]), T);
  }
  const b = BOARD_ID.exec(specId);
  if (b) {
    return boardShowcase(Number(b[1]), T) ?? server?.serverBoardShowcase(Number(b[1])) ?? null;
  }
  // (the router of a tier: the model the studio's wall and the room's shelf show, its first LAN and its WAN lit)
  const rt = routerTier(specId);
  // (a still has no link: its jacks' lights stay out, and no lamp is built for them)
  if (rt !== null) {
    return rt >= 1 && rt <= 4 ? routerShowcase(rt, T) : null;
  }
  const spec = getSpec(specId);
  if (!spec) {
    return null;
  }
  return isServerPart(spec) ? serverPart(spec, T) : partShowcase(spec, T);
}
