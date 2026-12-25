// Moves the pills, cards and marks of the Performance overlay with the camera. It decides the level and the parts to show (two signals that change seldom) and
// writes transforms, once each time the camera, the numbers or a box's size changed. A still view costs nothing.
import * as signals from '@preact/signals';
import * as place from '@/core/ui/place';
import { cardSpot, offSpot, tipSpot } from './cardSpot';
import * as die from './dieMarks';
import * as box from './heldBox';
import { layPills } from './layPills';
import * as next from './nextShow';
import { PartBoxes } from './perfBoxes';
import type { PerfModel } from './perfModel';
import type { PerfScene } from './perfScene';

type Rect = place.Rect;

const GAP_REM = 0.53;

const within = (r: Rect, f: Rect): boolean =>
  r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.w && r.y + r.h <= f.y + f.h;

export class PerfPlacer {
  readonly show = signals.signal<next.PerfShow | null>(null);
  /** The part whose full card shows beside its pill. */
  readonly tip = signals.signal<string | null>(null);
  private readonly boxes: PartBoxes;
  /** The boxes on the page: `<level>|<part>`, `tip`, `off`, `card|<part>`, `mark|<cache>`. */
  private readonly held = new Map<string, box.Held>();
  private marks: { cpu: string; list: die.DieMark[] } = { cpu: '', list: [] };
  private gap = 8;

  constructor(
    private readonly scene: PerfScene,
    private readonly model: signals.ReadonlySignal<PerfModel | null>,
  ) {
    this.boxes = new PartBoxes(scene);
  }

  /** The component gives its element; returns what lets go of it. */
  hold(key: string, el: HTMLElement): () => void {
    const held: box.Held = { el, w: el.offsetWidth, h: el.offsetHeight, spot: null };
    this.held.set(key, held);
    this.gap = GAP_REM * Number(getComputedStyle(document.documentElement).fontSize.replace('px', ''));
    // (the size is read when it changes only: reading it on every frame would lay the page out on every frame)
    const ro = new ResizeObserver(() => {
      held.w = el.offsetWidth;
      held.h = el.offsetHeight;
      this.update();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (this.held.get(key) === held) {
        this.held.delete(key);
      }
    };
  }

  /** Shows the box again if it has a place. */
  mark(key: string): void {
    const held = this.held.get(key);
    if (held?.spot) {
      held.el.classList.add('placed');
    }
  }

  /** The overlay goes off: the next time it starts over. */
  stop(): void {
    this.show.value = null;
    this.tip.value = null;
    this.boxes.clear();
  }

  update(): void {
    const model = this.model.peek(),
      board = this.boxes.rect('board');
    this.boxes.refresh();
    if (!model || !board) {
      return;
    }
    const free = this.scene.free();
    const parts = model.items.flatMap((it) => {
      const rect = this.boxes.of(it);
      return rect ? [{ it, rect }] : [];
    });
    const rectOf: next.Run['rectOf'] = (it) => this.boxes.of(it);
    const run = { model, free, parts, rectOf, share: Math.max(board.w / free.w, board.h / free.h) };
    this.publish(next.nextShow(run, this.scene, this.show.peek()));
    this.place(run);
  }

  private publish(show: next.PerfShow): void {
    const was = this.show.peek();
    if (was?.level !== show.level) {
      this.tip.value = null;
    }
    if (was === null || next.showKey(was) !== next.showKey(show)) {
      this.show.value = show;
    }
  }

  private place(run: next.Run): void {
    const show = this.show.peek();
    if (!run.model.powered) {
      this.put('off', (h) => offSpot(h, run.free, this.scene.blocked()));
    } else if (show?.level.startsWith('part:') === true) {
      this.placeCard(run, show.level.slice(5));
    } else if (show) {
      this.placePills(run, show);
    }
  }

  private placePills({ model, free, parts }: next.Run, { level, ids }: next.PerfShow): void {
    const pills = ids.flatMap((id) => {
      const it = model.byId.get(id),
        held = this.held.get(`${level}|${id}`),
        part = it && this.boxes.of(it);
      return held && part ? [{ it, w: held.w, h: held.h, part, was: held.spot?.slot }] : [];
    });
    const { gap } = this;
    const field = {
      free,
      gap,
      blocked: this.scene.blocked(),
      parts: parts.map((p) => p.rect),
      home: this.boxes.rect('case'),
    };
    for (const [id, { spot, line }] of layPills(pills, field)) {
      const el = this.held.get(`line|${level}|${id}`);
      this.put(`${level}|${id}`, () => spot);
      if (el) {
        box.putLine(el, line);
      }
    }
    const pill = this.held.get(`${level}|${this.tip.peek() ?? ''}`);
    this.put('tip', (h) =>
      pill?.spot ? tipSpot(h, { x: pill.spot.x, y: pill.spot.y, w: pill.w, h: pill.h }, { free, gap }) : null,
    );
  }

  private placeCard({ model, free }: next.Run, id: string): void {
    const marks = this.marksIn(free, model.cpu ?? ''),
      card = this.held.get(`card|${id}`);
    const keep = [...this.scene.blocked(), ...marks.flatMap(({ at }) => (at ? [at] : []))],
      spot = card && cardSpot(card, { free, keep, was: card.spot?.slot });
    this.put(`card|${id}`, () => spot ?? null);
    for (const { key, at } of marks) {
      const clear = at && !(card && spot && place.overlaps(at, { ...spot, w: card.w, h: card.h }));
      this.put(key, () => (clear === true ? { x: at.x, y: at.y, slot: 'on' } : null));
    }
  }

  /** The hit rates on their caches, each with its box; null: it is not whole in the free area. */
  private marksIn(free: Rect, cpu: string): { key: string; at: Rect | null }[] {
    if (this.marks.cpu !== cpu) {
      this.marks = { cpu, list: die.dieMarks(cpu) };
    }
    return this.marks.list.flatMap((mark) => {
      const key = `mark|${mark.key}`,
        held = this.held.get(key),
        on = this.scene.rectOf(mark.box);
      if (!held) {
        return [];
      }
      const { w, h } = held,
        at = on && { x: on.x + (on.w - w) / 2, y: on.y + (on.h - h) / 2, w, h };
      return [{ key, at: at && within(at, free) ? at : null }];
    });
  }

  private put(key: string, where: (h: box.Held) => box.Held['spot']): void {
    const held = this.held.get(key);
    if (held) {
      box.put(held, where(held));
    }
  }
}
