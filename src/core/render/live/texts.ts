import { Graphics, Text } from 'pixi.js';
import { HEAD, MONO } from '../ink';
import { blades, PSU_PANEL } from './features';
import type { Container, PsuTexts } from './types';

/** The pooled texts of the live layer, made once by `LiveState`'s constructor. */

/** The warning over the CPU (`BOARD DEAD`, `THROTTLED 80%`...). */
export function makeBadge(): Text {
  const t = new Text({
    text: '',
    style: { fontFamily: MONO, fontSize: 70, fontWeight: '700', fill: '#ffffff' },
    resolution: 2,
  });
  t.anchor.set(0.5, 0.5);
  return t;
}

const mkText = (size: number, head = false, right = false): Text => {
  const t = new Text({
    text: '',
    style: { fontFamily: head ? HEAD : MONO, fontSize: size, fontWeight: '700', fill: '#ffffff' },
    resolution: 2,
  });
  t.anchor.set(right ? 1 : 0, 0.5);
  return t;
};

/** The PSU panel's readout: load, budget, percentage, temperature, thermal state and fan speed. */
export function makePsuTexts(): PsuTexts {
  return {
    load: mkText(250, true),
    of: mkText(80),
    pct: mkText(80, true, true),
    temp: mkText(170, true),
    state: mkText(64, true),
    rpm: mkText(76, true),
  };
}

/** The PSU panel's little fan icon. */
export function fillPanelFan(panelFan: Container): void {
  const pf = new Graphics();
  blades(pf, { n: 5, r0: 22, r1: 120 }, { fill: '#ffffff', edge: '#ffffff', edgeW: 4 });
  panelFan.addChild(pf);
}

/** Put the PSU readout texts on the panel of the current tier (the panel moves with the board's height). */
export function placePsuTexts(tx: PsuTexts, panelFan: Container): void {
  const p = PSU_PANEL;
  tx.load.position.set(p.x + 50, p.y + 290);
  tx.of.position.set(p.x + 50, p.y + 475);
  tx.pct.position.set(p.x + 1100, p.y + 475);
  tx.temp.position.set(p.x + 1190, p.y + 290);
  tx.state.position.set(p.x + 1190, p.y + 475);
  tx.rpm.position.set(p.x + 1660, p.y + 475);
  panelFan.position.set(p.x + 1890, p.y + 285);
}
