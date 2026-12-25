// The machine's case (machine3d.ts): the shell of its tier with its basement, the light strips and the side panel.
import { own } from '@/core/render/three/materials';
import { CASE_KIND } from '@/features/room/render/shell/casedecor';
import { LAYOUT_CASE } from '../../layout/layout';
import { caseModel, innerStrips } from '../case3d';
import { GROMMETS } from '../casedetail3d';
import { fanHub } from '../fanhub3d';
import type { MachineParts } from './types';
import { spin } from './reveal';
import { sidePanel } from './sidepanel';
import { basement } from './basement';

/** The case of this tier, one of four (case3d.ts): its body stays, its outer side panel and glass fade as the camera comes in. */
export function buildCase(m: MachineParts): void {
  const kind = CASE_KIND[LAYOUT_CASE] ?? 'gamer',
    cm = caseModel(kind, m.T),
    shell = cm.root;
  m.caseRgb = cm.rgb;
  m.accent.setHex(cm.accent);
  m.strip = cm.strip;
  for (const s of cm.spins) {
    spin(m, s);
  }
  basement(m, kind, cm);
  // light strips along the inside of the top and the front (`innerStrips`)
  const strips = innerStrips(kind, cm);
  for (const [i, s] of strips.roots.entries()) {
    s.name = `case strip ${i}`;
    m.root.add(s);
  }
  m.head.caseRoots.push(...strips.roots);
  for (const l of strips.spins) {
    spin(m, l);
  }
  shell.add(fanHub());
  const hinge = sidePanel(m, kind, cm);
  m.root.add(shell, hinge);
  m.head.caseRoots.push(shell, hinge);
  m.grommets = GROMMETS[kind];
  m.leds = cm.leds;
  m.button = cm.button;
  for (const l of Object.values(cm.leds)) {
    own(l);
  }
  own(cm.strip);
  m.head.keep.push(...cm.screws);
}
