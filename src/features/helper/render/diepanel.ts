/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
// One worked-out die of a helper module (helperplans.ts): its floorplan drawn in the CPU die's style, and over it what moves (the lit parts and texts of the
// symbols, the glow of the blocks at work, the packets on the wires). The drawing alone is the still of the gallery and of Build my PC.

import { Container, Graphics } from 'pixi.js';
import { box, mix } from '@/core/render/ink';
import type { Theme } from '@/core/render/theme';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import type * as blockkit from '@/features/cpu/render/die/blockkit';
import * as dieart from '@/features/cpu/render/die/dieart';
import * as diepulse from '@/features/cpu/render/die/diepulse';
import { penOf, symbolArea } from './helperpen';
import type * as penTypes from './helperpen';
import type * as planTypes from './helperplans';

type Block = planTypes.HelperBlock;
type Kind = planTypes.HelperBlockKind;

/** A block's symbol: how it is drawn, and what it shows in the state `S`. */
export interface LiveSymbol<S> {
  color: penTypes.Key;
  draw: (pen: penTypes.Pen) => void;
  live: (a: Rect, s: S) => penTypes.Live;
}

export interface DieSpec<S> {
  plan: planTypes.HelperPlan;
  symbols: Partial<Record<Kind, LiveSymbol<S>>>;
}

/** A packet to send: the wire, against its direction or not, when (ms) and how long it takes. */
export interface Send {
  link: string;
  back?: boolean;
  t0: number;
  dur: number;
  color: penTypes.Key;
}

const TEXT = 1.25;

const areaOf = (b: Block): Rect => symbolArea(b.rect, b.sub !== undefined);

function styleOf<S>(spec: DieSpec<S>): dieart.PlanStyle<Block, planTypes.HelperLink> {
  return {
    color: (T, b) => T[spec.symbols[b.kind]?.color ?? 'mute'],
    linkColor: (T, l) => T[l.kind === 'data' ? 'st' : 'mute'],
    frame: () => false,
    symbol: areaOf,
    draw: (g: Graphics, b: Block, to: blockkit.GlyphPen) => {
      spec.symbols[b.kind]?.draw(penOf(g, to));
    },
    cells: () => [],
    text: TEXT,
  };
}

/** The die's floor over `r`, its rim in the colour `rim`. */
export function dieFloor(g: Graphics, T: Theme, { r, rim }: { r: Rect; rim: string }): void {
  g.roundRect(r.x, r.y, r.w, r.h, 6)
    .fill({ color: mix(T.die, '#000000', 0.25) })
    .stroke({ width: 4, color: mix(T.line, rim, 0.6) });
}

interface Glow {
  v: number;
  color: string;
}

export class DiePanel<S> {
  readonly root = new Container();
  /** The names and the second lines of the drawing, and the live texts: they come in by zoom. */
  readonly words: Container[];
  private readonly fine = new Container();
  private readonly glowG = new Graphics();
  private readonly litG = new Graphics();
  private readonly trailG = new Graphics();
  private readonly packetG = new Graphics();
  private readonly texts = new Map<string, diepulse.CellTexts>();
  private readonly glow = new Map<string, Glow>();
  private readonly trails = new Map<string, diepulse.Trail>();
  private packets: diepulse.Packet[] = [];

  constructor(
    private readonly T: Theme,
    private readonly spec: DieSpec<S>,
  ) {
    const { plan } = spec,
      floor = new Graphics(),
      style = styleOf(spec);
    dieFloor(floor, T, { r: plan.die, rim: T.alu });
    dieart.planFar(floor, T, { blocks: plan.blocks, style });
    const near = dieart.planNear(T, plan, style);
    this.root.addChild(floor, near.wires, near.cells, this.glowG, this.litG, this.trailG, this.packetG);
    this.root.addChild(near.names, near.subs, this.fine);
    this.words = [near.names, near.subs, this.fine];
  }

  send({ link, back = false, t0, dur, color }: Send): void {
    const l = this.spec.plan.links.find((x) => x.id === link);
    if (l) {
      const { packet, trail } = diepulse.packetOn(l, { reverse: back, t0, dur, color: this.T[color] });
      this.packets.push(packet);
      this.trails.set(link, trail);
    }
  }

  /** Per frame: the state, the blocks at work, and the panel's clock (ms). */
  frame(s: S, active: readonly Kind[], now: number): void {
    const { T, litG } = this;
    this.stepGlow(active);
    litG.clear();
    for (const b of this.spec.plan.blocks) {
      const live = this.spec.symbols[b.kind]?.live(areaOf(b), s);
      for (const l of live?.lit ?? []) {
        box(litG, l.rect.x, l.rect.y, l.rect.w, l.rect.h, 1.5, { fill: T[l.color], fa: l.a });
      }
      const ct = this.texts.get(b.id) ?? new diepulse.CellTexts(this.fine);
      this.texts.set(b.id, ct);
      for (const [i, x] of (live?.texts ?? []).entries()) {
        ct.line(i, { text: x.text, rect: x.rect, color: T.ink, fit: x.fit, cap: x.cap });
      }
      ct.hideFrom(live?.texts.length ?? 0);
    }
    diepulse.drawTrails(this.trailG, this.trails, { now, zoom: 1 });
    this.packets = diepulse.drawPackets(this.packetG, this.packets, { now, zoom: 1, ink: T.ink });
  }

  private stepGlow(active: readonly Kind[]): void {
    for (const id of active) {
      const color = this.T[this.spec.symbols[id]?.color ?? 'mute'];
      this.glow.set(id, { v: Math.min(1, (this.glow.get(id)?.v ?? 0) + 0.2), color });
    }
    this.glowG.clear();
    for (const [id, g] of this.glow) {
      if (!active.some((k) => k === id)) {
        g.v *= 0.9;
      }
      const r = this.spec.plan.blocks.find((b) => b.id === id)?.rect;
      if (r && g.v > 0.02) {
        box(this.glowG, r.x, r.y, r.w, r.h, 3, {
          fill: g.color,
          fa: 0.13 * g.v,
          stroke: g.color,
          lw: 3,
          sa: 0.6 * g.v,
        });
      }
    }
  }
}
