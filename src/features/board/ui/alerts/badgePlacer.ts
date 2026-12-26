// Keeps the marks of the alerts at their parts. It writes the badges' transforms, and only when the camera, the layout or the alerts changed: a still view
// costs nothing. What the badges are (a signal) changes only when some join or part.
import { signal } from '@preact/signals';
import * as place from '@/core/ui/place';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';
import { PartBoxes } from '../perf/perfBoxes';
import type { PerfScene } from '../perf/perfScene';
import { placedBoxes, remNow } from '../status/useFollow';
import * as places from './badgePlace';

type Badge = places.Badge;

/** The badge's side (`.al-badge` in status.css has the same). */
const SIZE_REM = 1.73;
const GAP_REM = 0.4;
/** A part that goes in or comes out rests after about these times (ms). */
const SETTLE_MS = [300, 1000, 2200];

const translate = (el: HTMLElement, x: number, y: number): void => {
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
};

export class BadgePlacer {
  readonly badges = signal<readonly Badge[]>([]);
  /** The badge whose words show. */
  readonly open = signal<string | null>(null);
  private readonly boxes: PartBoxes;
  private readonly held = new Map<string, HTMLElement>();
  private tip: HTMLElement | null = null;
  private alerts: readonly Alert[] = [];
  private closing: ReturnType<typeof setTimeout> | undefined;
  private settling: ReturnType<typeof setTimeout>[] = [];
  /** The badges with their places of this moment. */
  private spots: readonly Badge[] = [];

  constructor(private readonly scene: PerfScene) {
    this.boxes = new PartBoxes(scene);
  }

  /** Other alerts to mark: the parts are looked up again, now and when what was fitted or taken out has come to rest (the camera may stand still). */
  mark(alerts: readonly Alert[]): void {
    this.alerts = alerts;
    this.look();
    this.settle();
    this.settling = SETTLE_MS.map((ms) =>
      setTimeout(() => {
        this.look();
      }, ms),
    );
  }

  private look(): void {
    this.boxes.clear();
    this.update();
  }

  private settle(): void {
    for (const t of this.settling) {
      clearTimeout(t);
    }
    this.settling = [];
  }

  /** The component gives a badge's element; returns what lets go of it. */
  hold(key: string, el: HTMLElement): () => void {
    this.held.set(key, el);
    this.write();
    return () => {
      placedBoxes.delete(el);
      if (this.held.get(key) === el) {
        this.held.delete(key);
      }
    };
  }

  holdTip(el: HTMLElement): () => void {
    this.tip = el;
    this.write();
    return () => {
      this.tip = null;
    };
  }

  /** Shows the words of a badge, or (after a moment, so that the pointer can go to them) hides them. */
  show(key: string | null): void {
    clearTimeout(this.closing);
    if (key === null) {
      this.closing = setTimeout(() => {
        this.open.value = null;
      }, 160);
    } else {
      this.open.value = key;
    }
  }

  close(): void {
    clearTimeout(this.closing);
    this.open.value = null;
  }

  stop(): void {
    this.close();
    this.settle();
    this.badges.value = [];
    this.spots = [];
    this.boxes.clear();
  }

  update(): void {
    this.boxes.refresh();
    // (`blocked` has every box of the overlays: a mark is not in its own way. `write` puts them back)
    for (const el of this.held.values()) {
      placedBoxes.delete(el);
    }
    const free = this.scene.free(),
      size = SIZE_REM * remNow(),
      blocked = this.scene.blocked();
    const marks = this.alerts.flatMap((a) => {
      const rect = a.at === null ? null : this.boxes.rect(a.at);
      return rect ? [{ id: alertId(a), level: a.level, rect }] : [];
    });
    const was = this.badges.peek(),
      now = places.badgesOf(marks, { size, free }, was).filter((b) => {
        const box = { x: b.x - size / 2, y: b.y - size / 2, w: size, h: size };
        return !blocked.some((r) => place.overlaps(r, box));
      });
    this.spots = now;
    if (!places.sameBadges(was, now)) {
      this.badges.value = now;
    }
    this.write();
  }

  private write(): void {
    const rem = remNow(),
      size = SIZE_REM * rem;
    for (const { key, x, y } of this.spots) {
      const el = this.held.get(key);
      if (el) {
        translate(el, x - size / 2, y - size / 2);
        el.classList.add('placed');
        placedBoxes.set(el, { x: x - size / 2, y: y - size / 2, w: size, h: size });
      }
    }
    const on = this.spots.find((b) => b.key === this.open.peek());
    if (this.tip && on) {
      const { tip } = this,
        at = place.placePopup(
          { x: on.x - size / 2, y: on.y - size / 2, w: size, h: size },
          { w: tip.offsetWidth, h: tip.offsetHeight },
          { free: this.scene.free(), gap: GAP_REM * rem, order: ['right', 'left', 'below', 'above'] },
        );
      translate(tip, at.x, at.y);
      tip.classList.add('placed');
    }
  }
}
