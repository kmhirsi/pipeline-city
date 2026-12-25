// What the Performance overlay shows next: the level, the parts, and the marks on the open die.
import type { Rect } from '@/core/ui/place';
import { dieFace, dieOpen } from './dieMarks';
import type { PerfItem } from './perfItems';
import * as levels from './perfLevel';
import type { PerfModel } from './perfModel';
import { boardCards } from './perfPick';
import { inView } from './perfPlace';
import type { PerfScene } from './perfScene';

export interface PerfShow {
  level: levels.PerfLevel;
  /** The parts with a pill or a card. */
  ids: readonly string[];
  /** The die is open and the hit rates stand on it. */
  marks: boolean;
}

/** One run's measures. */
export interface Run {
  model: PerfModel;
  free: Rect;
  parts: { it: PerfItem; rect: Rect }[];
  /** Where an item's part is on screen. */
  rectOf: (it: PerfItem) => Rect | null;
  /** The board's size as a share of the free area. */
  share: number;
}

const idsOf = (items: readonly PerfItem[]): string[] => items.map((it) => it.id);

export function nextShow({ model, free, parts, share, rectOf }: Run, scene: PerfScene, was: PerfShow | null): PerfShow {
  const view = { share, room: scene.atRoom(), free, parts: parts.map((p) => ({ id: p.it.id, rect: p.rect })) },
    seen = levels.levelAt(view, was?.level ?? null),
    level = seen === 'room' && !scene.room ? 'case' : seen,
    shown = new Set(was?.level === level ? was.ids : []);
  if (level === 'case') {
    return { level, ids: idsOf(model.pills(shown)), marks: false };
  }
  if (level === 'board') {
    const near = model.cards.filter((it) => {
      const rect = rectOf(it);
      return rect !== null && inView(rect, free);
    });
    return { level, ids: idsOf(boardCards(near, shown)), marks: false };
  }
  const cpu = model.items.find((it) => it.kind === 'cpu');
  // (an upright area, a phone, has no room for the marks beside the card: the card keeps the hit rates)
  const face = cpu && level === `part:${cpu.id}` && free.w > free.h ? scene.rectOf(dieFace()) : null;
  return { level, ids: [], marks: face !== null && dieOpen(face.w) };
}

/** The same for the player's eye: the same parts in another order are no change. */
export const showKey = (s: PerfShow): string => [s.level, s.marks, ...[...s.ids].toSorted()].join('|');
