// The words on the air conditioner's inside: what happens at the four places where something happens.
import type * as threeTypes from 'three';
import { Vector3 } from 'three';
import type { AirTag } from '@/features/board/render/three/air/tagTypes';
import { mm } from '@/features/board/render/three/rack/plan';
import type { Cycle } from './cycle';
import { OUTSIDE, TUBES } from './plan';
import type * as planTypes from './plan';

interface Label {
  id: string;
  at: planTypes.P3;
  text: string;
  tone: AirTag['tone'];
}

const deg = (t: number): string => `${Math.round(t)} °C`;
const bar = (b: number): string => `${Math.round(b)} bar`;

/** `runs`: the compressor turns. */
export function labelsOf(c: Cycle, runs: boolean): Label[] {
  const { compressor: p, coil, valve } = OUTSIDE,
    [, hot = 0] = c.temps,
    [z, y] = TUBES[5] ?? [150, 200],
    at: planTypes.P3 = [-60, y, z];
  if (!runs) {
    return [{ id: 'coil', at, text: 'The compressor stands: no heat moves', tone: 'dim' }];
  }
  return [
    { id: 'coil', at, text: `Cold coil, ${deg(c.coldC)}: takes the heat of the room`, tone: 'dim' },
    {
      id: 'compressor',
      at: [p.x, p.y0 + 40, p.z + p.r],
      text: `Compressor: ${bar(c.lowBar)} to ${bar(c.highBar)}, ${deg(hot)}`,
      tone: 'heat',
    },
    {
      id: 'warm',
      at: [coil.x1 + 60, coil.y0 + 60, coil.z],
      text: `Warm coil, ${deg(c.warmC)}: gives the heat to the street`,
      tone: 'heat',
    },
    {
      id: 'valve',
      at: [valve.x, valve.y + 60, valve.z],
      text: `Valve: back to ${bar(c.lowBar)}, and cold`,
      tone: 'dim',
    },
  ];
}

/** The same as the overlay's pills, each at its place in the world. */
export const tagsOf = (cycle: Cycle, runs: boolean, root: threeTypes.Object3D): AirTag[] =>
  labelsOf(cycle, runs).map(({ id, at: [x, y, z], text, tone }) => {
    const p = root.localToWorld(new Vector3(mm(x), mm(y), mm(z)));
    return { id: `aircon-${id}`, at: [p.x, p.y, p.z], text, tone };
  });
