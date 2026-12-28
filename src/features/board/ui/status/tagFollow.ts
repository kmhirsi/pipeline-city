// Keeps the tags of the machines out of focus over their cases (`tagPlan.ts` says which there are). Like `useFollow.ts` it writes transforms only, when the camera or
// the free area moved; the tags are drawn again only when some shrink, join or go.
import { effect, signal } from '@preact/signals';
import { viewInset } from '@/app/hover';
import { cameraRev, highlight } from '@/app/interaction';
import { caseOf } from '@/app/pcId';
import { snapshot } from '@/app/store';
import type * as place from '@/core/ui/place';
import { planKey, planTags } from './tagPlan';
import type * as plans from './tagPlan';
import * as follow from './useFollow';

/** The tags' sizes (rem): `.st-other` in status.css has the same. */
const SIZES = { full: { w: 15.5, h: 3.6 }, short: { w: 9, h: 3.3 }, joined: { w: 12.5, h: 3.3 } } as const;
/** What stands over the room and moves by itself: the messages, the guide's card, the fleet strip, the count of the machines that no tag shows. */
const OVER = '.hud-lane, .card.tut, .hud-fleet, .st-away';

/** A machine or a thing that wants a tag, and the shelf it stands on. */
export type Wants = Omit<plans.Tagged, 'at'>;

export const keyOf = ({ ids }: Pick<plans.Tag, 'ids'>): string => ids.join('-');

const scaled = (rem: number, { w, h }: { w: number; h: number }): { w: number; h: number } => ({
  w: w * rem,
  h: h * rem,
});

export class TagFollower {
  readonly plan = signal<plans.TagPlan>({ tags: [], away: [] });
  private readonly held = new Map<string, HTMLElement>();
  private machines: readonly Wants[] = [];
  private now: plans.TagPlan = { tags: [], away: [] };
  private over: place.Rect[] = [];
  private rem = 16;

  /** Other machines, or other boxes in the way: the tags find their places again. */
  show(machines: readonly Wants[]): void {
    this.machines = machines;
    this.measure();
  }

  /** The component gives a tag's element; returns what lets go of it. */
  hold(key: string, el: HTMLElement): () => void {
    this.held.set(key, el);
    this.write();
    return () => {
      follow.placedBoxes.delete(el);
      if (this.held.get(key) === el) {
        this.held.delete(key);
      }
    };
  }

  /** Follows the camera; returns the stop. */
  start(): () => void {
    const measure = (): void => {
      this.measure();
    };
    const camera = effect(() => {
        // Read the three signals so that the effect runs again when one of them changes.
        if ([cameraRev.value, viewInset.value, highlight.value].length > 0) {
          this.update();
        }
      }),
      // (the page is measured with the game's beat, not on every frame of a flight)
      beat = effect(() => {
        if (snapshot.value !== null) {
          measure();
        }
      });
    window.addEventListener('resize', measure);
    return () => {
      camera();
      beat();
      window.removeEventListener('resize', measure);
    };
  }

  private measure(): void {
    this.rem = follow.remNow();
    this.over = [...document.querySelectorAll(OVER)].map((el) => follow.rectOf(el)).filter((r) => r.w > 0 && r.h > 0);
    this.update();
  }

  private update(): void {
    const { rem } = this,
      own = ['st-tag', 'st-warnings'].flatMap((c) => follow.placedBox(c) ?? []),
      aims = highlight.peek().flatMap((id) => follow.shownRect(id) ?? []);
    this.now = planTags(
      this.machines.map((m) => ({ ...m, at: follow.shownRect(typeof m.id === 'number' ? caseOf(m.id) : m.id) })),
      {
        ...follow.roomNow(rem),
        sizes: { full: scaled(rem, SIZES.full), short: scaled(rem, SIZES.short), joined: scaled(rem, SIZES.joined) },
        taken: [...own, ...this.over, ...aims],
        monitor: follow.shownRect('monitor'),
      },
    );
    if (planKey(this.now) !== planKey(this.plan.peek())) {
      this.plan.value = this.now;
    }
    this.write();
  }

  private write(): void {
    for (const t of this.now.tags) {
      const el = this.held.get(keyOf(t));
      if (el) {
        el.style.transform = `translate(${Math.round(t.x)}px, ${Math.round(t.y)}px)`;
        el.classList.add('placed');
        follow.placedBoxes.set(el, { x: t.x, y: t.y, ...scaled(this.rem, SIZES[t.form]) });
      }
    }
  }
}
