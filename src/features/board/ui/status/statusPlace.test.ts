import { describe, expect, it } from 'vitest';
import { overlaps } from '@/core/ui/place';
import {
  belowMessages,
  hangPlace,
  listPlace,
  otherPlace,
  pillPlace,
  platePlace,
  tagPlace,
  underCard,
  warningsPlace,
} from './statusPlace';

// The room view of the approved design: 1600 x 900, the case at the right of the desk and the heap at its foot.
const pc = { x: 1075, y: 312, w: 372, h: 328 };
const heap = { x: 1065, y: 644, w: 90, h: 24 };
const room = { free: { x: 8, y: 70, w: 1584, h: 740 }, gap: 12 };
const tag = { x: 1041, y: 224, w: 440, h: 68 };
const monitor = { x: 420, y: 250, w: 620, h: 370 };
const phone = { free: { x: 8, y: 120, w: 374, h: 560 }, gap: 12 };

describe('where the Status overlay stands', () => {
  it('puts the tag over the middle of the case, and never out of the free area', () => {
    expect(tagPlace(pc, { w: 400, h: 68 }, room)).toStrictEqual({ x: 1061, y: 232 });
    expect(tagPlace({ ...pc, y: 60 }, { w: 400, h: 68 }, room)?.y).toBe(70);
    expect(tagPlace({ ...pc, x: 1400 }, { w: 400, h: 68 }, room)?.x).toBe(1192);
    expect(tagPlace({ ...pc, x: 1700 }, { w: 400, h: 68 }, room)).toBeNull();
  });

  it('puts the other machines right of the tag, else left of it, else over it', () => {
    const size = { w: 220, h: 50 },
      wide = { x: 600, y: 224, w: 440, h: 68 };
    expect(otherPlace(wide, size, { ...room, index: 0 })).toStrictEqual({ x: 1052, y: 242 });
    expect(otherPlace(wide, size, { ...room, index: 1 })).toStrictEqual({ x: 1284, y: 242 });
    expect(otherPlace(wide, size, { ...room, index: 2 })).toStrictEqual({ x: 1052, y: 298 });
    expect(otherPlace(tag, size, { ...room, index: 0 })).toStrictEqual({ x: 809, y: 242 });
    const onPhone = { x: 8, y: 300, w: 374, h: 68 };
    expect(otherPlace(onPhone, size, { ...phone, index: 0 })).toStrictEqual({ x: 85, y: 244 });
    expect(otherPlace({ ...onPhone, y: 130 }, size, { ...phone, index: 0 })).toStrictEqual({ x: 85, y: 204 });
  });

  it('puts the plate of a case in view over it, and beside the tag where it would cover the tag', () => {
    const size = { w: 230, h: 54 },
      shown = { x: 510, y: 0, w: 230, h: 100 },
      top = { x: 594, y: 69, w: 424, h: 68 };
    expect(platePlace(pc, size, { ...room, index: 0, tag: top })).toStrictEqual({ x: 1146, y: 246 });
    const at = platePlace(shown, size, { ...room, index: 0, tag: top });
    expect(at).toStrictEqual({ x: 1030, y: 83 });
    expect(platePlace(shown, size, { ...room, index: 0, tag: null })).toStrictEqual({ x: 510, y: 70 });
  });

  it('puts the warnings left of the case, else right of it, else nowhere', () => {
    const size = { w: 316, h: 104 },
      clear = { tag: null, monitor: null };
    expect(warningsPlace(pc, size, { ...room, ...clear })).toStrictEqual({ x: 747, y: 324 });
    expect(warningsPlace({ ...pc, x: 200 }, size, { ...room, ...clear })?.x).toBe(584);
    expect(warningsPlace({ x: 10, y: 300, w: 370, h: 300 }, size, { ...phone, ...clear })).toBeNull();
  });

  it('hangs the warnings of a server under its tag, in the free area', () => {
    const size = { w: 316, h: 104 },
      at = hangPlace(tag, size, room);
    expect(at).toStrictEqual({ x: tag.x + tag.w / 2 - size.w / 2, y: tag.y + tag.h + room.gap / 2 });
    expect(hangPlace(null, size, room)).toBeNull();
  });

  it('keeps the warnings off the monitor: above the tag, or over the case when they are too many', () => {
    const clear = { ...room, tag, monitor },
      few = { w: 316, h: 104 },
      many = { w: 316, h: 270 };
    expect(warningsPlace(pc, few, clear)).toStrictEqual({ x: 1103, y: 108 });
    expect(warningsPlace(pc, many, clear)).toStrictEqual({ x: 1103, y: 324 });
    expect(overlaps({ x: 1103, y: 108, ...few }, tag)).toBe(false);
  });

  it("goes down below the guide's card, where there is room", () => {
    const card = { x: 0, y: 90, w: 375, h: 205 },
      size = { w: 314, h: 48 };
    expect(underCard({ x: 257, y: 127 }, size, { ...room, card })).toStrictEqual({ x: 257, y: 307 });
    expect(underCard({ x: 400, y: 127 }, size, { ...room, card })).toStrictEqual({ x: 400, y: 127 });
    expect(underCard({ x: 257, y: 127 }, { w: 314, h: 600 }, { ...room, card })).toStrictEqual({ x: 257, y: 127 });
  });

  it('puts the pill right of the heap, and left of it at the edge', () => {
    expect(pillPlace(heap, { w: 66, h: 30 }, room)).toStrictEqual({ x: 1167, y: 641 });
    expect(pillPlace({ ...heap, x: 1490 }, { w: 66, h: 30 }, room)?.x).toBe(1412);
  });

  it('puts the list beside the case, level with the heap, over neither', () => {
    const size = { w: 376, h: 330 },
      p = listPlace(heap, size, { ...room, pc, pill: null, monitor: null });
    expect(p).toStrictEqual({ x: 677, y: 338 });
    expect(overlaps({ ...p, ...size }, pc)).toBe(false);
    expect(overlaps({ ...p, ...size }, heap)).toBe(false);
  });

  it('puts the list right of the pill where the left spot would cover the monitor', () => {
    const size = { w: 330, h: 270 },
      pill = { x: 1167, y: 641, w: 66, h: 30 },
      p = listPlace(heap, size, { ...room, pc, pill, monitor });
    expect(p).toStrictEqual({ x: 1245, y: 540 });
    for (const thing of [monitor, tag, heap, pill]) {
      expect(overlaps({ ...p, ...size }, thing)).toBe(false);
    }
  });

  it('goes under a message at the top, and stays where it is without one', () => {
    const size = { w: 400, h: 68 },
      messages = { x: 500, y: 61, w: 600, h: 35, gap: 6 };
    expect(belowMessages({ x: 595, y: 69 }, size, messages)).toStrictEqual({ x: 595, y: 102 });
    expect(belowMessages({ x: 595, y: 224 }, size, messages).y).toBe(224);
    expect(belowMessages({ x: 595, y: 69 }, size, { ...messages, w: 0, h: 0 }).y).toBe(69);
  });

  it('keeps the list on a phone screen, over the heap', () => {
    const at = { x: 60, y: 500, w: 60, h: 16 },
      size = { w: 374, h: 300 },
      p = listPlace(at, size, { ...phone, pc: { x: 60, y: 260, w: 280, h: 240 }, pill: null, monitor: null });
    expect(p).toStrictEqual({ x: 8, y: 188 });
    expect(overlaps({ ...p, ...size }, at)).toBe(false);
  });
});
