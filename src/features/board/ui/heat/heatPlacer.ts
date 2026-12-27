// Moves the boxes, the tags and the card of the Airflow overlay with the camera. It writes transforms, once each time the camera, the numbers or a box's size
// changed. A still view costs nothing.
import * as signals from '@preact/signals';
import type { Rect } from '@/core/ui/place';
import { offSpot } from '../perf/cardSpot';
import * as held from '../perf/heldBox';
import { leaderOf } from '../perf/leader';
import { PartBoxes } from '../perf/perfBoxes';
import type { HeatBox } from './heatBoxes';
import * as lay from './heatLay';
import * as models from './heatModel';
import type { HeatLevel, HeatScene } from './heatScene';

/** After a flight to another machine its parts come a little later: the overlay looks for them again after these times (ms). */
const LOOK_AGAIN = [300, 1200];

interface Shown {
  boxes: signals.ReadonlySignal<readonly HeatBox[]>;
  model: signals.ReadonlySignal<models.HeatModel | null>;
}

const rectAt = (box: held.Held | undefined): Rect | null =>
  box?.spot ? { x: box.spot.x, y: box.spot.y, w: box.w, h: box.h } : null;

export class HeatPlacer {
  readonly level = signals.signal<HeatLevel>(null);
  /** The tag whose small card shows. */
  readonly tip = signals.signal<string | null>(null);
  /** The boxes on the page: `m|<machine>`, `t|<part>`, `card`, `tip`, `scale`, `off`, and `line|` and `dot|` before the name of a box. */
  private readonly held = new held.HeldBoxes(() => {
    this.update();
  });
  private readonly rects: PartBoxes;
  private again: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private readonly scene: HeatScene,
    private readonly shown: Shown,
  ) {
    this.rects = new PartBoxes(scene);
  }

  hold(key: string, el: HTMLElement): () => void {
    return this.held.hold(key, el);
  }

  mark(key: string): void {
    this.held.mark(key);
  }

  /** The overlay goes off: the next time it starts over. */
  stop(): void {
    this.level.value = null;
    this.tip.value = null;
    this.look([]);
    this.rects.clear();
  }

  /** The machines or the parts are others: their places in the world are measured again. */
  renew(): void {
    this.rects.clear();
    this.look(LOOK_AGAIN);
  }

  update(): void {
    const level = this.scene.level();
    if (level !== this.level.peek()) {
      this.tip.value = null;
      this.level.value = level;
      this.renew();
    }
    if (level === 'near') {
      this.rects.refresh();
      this.placeNear();
    } else if (level) {
      this.placeMachines();
    }
  }

  private look(times: readonly number[]): void {
    for (const t of this.again) {
      clearTimeout(t);
    }
    this.again = times.map((ms) =>
      setTimeout(() => {
        this.rects.clear();
        this.update();
      }, ms),
    );
  }

  private placeMachines(): void {
    const free = this.scene.free(),
      { gap } = this.held,
      boxes = this.shown.boxes.peek();
    const at = boxes.flatMap((b): lay.MachineAt[] => {
      const box = this.held.get(`m|${b.key}`),
        rect = box && this.rects.rect(b.at);
      return box && rect ? [{ id: b.key, w: box.w, h: box.h, at: rect, side: b.side, was: box.spot?.slot }] : [];
    });
    const spots = lay.layMachines(at, { free, gap: 1.5 * gap, blocked: this.scene.blocked() });
    for (const { key, part, size } of boxes) {
      const name = `m|${key}`,
        spot = spots.get(key) ?? null;
      this.held.put(name, () => spot);
      this.lead(name, spot && part !== null && size === 'full' ? this.rects.rect(part) : null);
    }
  }

  private placeNear(): void {
    const model = this.shown.model.peek(),
      free = this.scene.free(),
      blocked = this.scene.blocked();
    if (!model) {
      return;
    }
    if (!model.powered) {
      this.held.put('off', (h) => offSpot(h, free, blocked));
      return;
    }
    const home = this.rects.rect(this.scene.home()),
      { gap } = this.held,
      tags = this.tagsIn(model);
    this.held.put('card', (h) =>
      lay.cardPlace(
        { w: h.w, h: h.h, was: h.spot?.slot },
        { free, gap, home, keep: [...blocked, ...tags.filter((t) => t.hot).map((t) => t.part)] },
      ),
    );
    const card = rectAt(this.held.get('card'));
    this.held.put('scale', (h) => ({
      slot: 'scale',
      x: Math.min(Math.max(free.x, (home?.x ?? 0) + 2 * gap), free.x + free.w - h.w),
      y: Math.max(free.y, (home?.y ?? 0) + 2 * gap),
    }));
    const scale = rectAt(this.held.get('scale')),
      taken = [...blocked, ...(card ? [card] : []), ...(scale ? [scale] : [])];
    const spots = lay.layTags(tags, { free, gap, home, blocked: taken, parts: tags.map((t) => t.part) });
    for (const { id, hot, part } of tags) {
      this.held.put(`t|${id}`, () => spots.get(id) ?? null);
      this.lead(`t|${id}`, hot ? part : null);
    }
    this.lead('card', model.culprit === null ? null : this.rects.rect(model.culprit));
    const from = rectAt(this.held.get(`t|${this.tip.peek() ?? ''}`)),
      keep = tags.flatMap(({ id, hot }) => (hot && id !== this.tip.peek() ? [rectAt(this.held.get(`t|${id}`))] : []));
    this.held.put('tip', (h) =>
      from ? lay.tipPlace(h, from, { free, gap, keep: [...keep, card].filter((r) => r !== null) }) : null,
    );
  }

  private tagsIn({ items }: models.HeatModel): lay.TagAt[] {
    return items.flatMap((p) => {
      const id = models.tagOf(p),
        box = this.held.get(`t|${id}`),
        middle = p.ids[Math.floor(p.ids.length / 2)],
        part = box && this.rects.rect(middle ?? p.id);
      return box && part ? [{ id, w: box.w, h: box.h, part, was: box.spot?.slot, hot: p.tone !== 'ok' }] : [];
    });
  }

  /** The line from a box to a thing, with a ring at its end; null: none. */
  private lead(name: string, to: Rect | null): void {
    const from = rectAt(this.held.get(name)),
      line = from && to && leaderOf(from, to, { gap: this.held.gap });
    this.held.line(`line|${name}`, line);
    this.held.put(`dot|${name}`, (h) =>
      line
        ? {
            slot: 'dot',
            x: line.x + Math.cos(line.turn) * line.length - h.w / 2,
            y: line.y + Math.sin(line.turn) * line.length - h.h / 2,
          }
        : null,
    );
  }
}
