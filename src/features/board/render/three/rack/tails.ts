// What the rear wall of a server shows at each card slot (docs/render/rack.md "Inside a server"): the cover of an empty slot, or the bracket of its card while the
// card itself is not drawn. Both are built when they first show.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { alike } from './alike';
import { slotTail } from './cardspot';
import type * as cardspotTypes from './cardspot';
import { settled } from './kit';
import type * as planTypes from './plan';
import { riserSlots } from './serverplan';

type Cards = readonly (cardspotTypes.ServerCard | null)[];
const COVER = 'cover';

export class Tails {
  readonly root = new Group();
  private readonly made: Map<string, threeTypes.Object3D>[];
  private cards: Cards = [];
  private inside = false;

  constructor(
    private readonly plan: Pick<planTypes.Chassis, 'd'>,
    cards: Cards,
  ) {
    this.made = riserSlots(plan).map(() => new Map<string, threeTypes.Object3D>());
    this.root.name = 'server slot tails';
    this.set(cards);
  }

  /** The cards by slot. Returns whether something came or went. */
  set(cards: Cards): boolean {
    this.cards = cards;
    return this.show();
  }

  /** The cards themselves are drawn (they have brackets of their own), or not. */
  under(inside: boolean): boolean {
    if (inside === this.inside) {
      return false;
    }
    this.inside = inside;
    return this.show();
  }

  private show(): boolean {
    let changed = false;
    for (const [i, slot] of riserSlots(this.plan).entries()) {
      const card = this.cards[i] ?? null,
        key = card ? `${card.kind} ${card.visual}` : COVER,
        made = this.made[i];
      if (made && !made.has(key)) {
        const tail = alike(settled(slotTail(slot, this.plan.d, card)));
        made.set(key, tail);
        this.root.add(tail);
        changed = true;
      }
      for (const [name, tail] of made ?? []) {
        const on = name === key && (card === null || !this.inside);
        changed ||= tail.visible !== on;
        tail.visible = on;
      }
    }
    return changed;
  }
}
