// MOCK (docs/BRAND_CHOICE.md): a maker's lockup or its mark alone, drawn from its brand module.
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import * as brands from '@/core/render/brands';
import { BRAND_MOCK } from '@/features/board/sim/specs';
import { rem } from '@/core/ui/kit/units';

import { makerOf } from './makers';

/** The picture's scale: sharp at twice the pixels. */
const K = 4;
const PAD = 0.06;

export function MakerMark({ id, h, word = false }: { id: brands.BrandId; h: number; word?: boolean }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null),
    w = brands.lockupWidth(id, 1, { word }) + 2 * PAD;
  useLayoutEffect(() => {
    const cv = ref.current,
      c = cv?.getContext('2d');
    if (!cv || !c) {
      return;
    }
    const px = h * K;
    cv.width = Math.ceil(w * px);
    cv.height = Math.ceil((1 + 2 * PAD) * px);
    brands.drawLockup(c, id, { x: PAD * px, y: cv.height / 2, h: px, ink: brands.BRANDS[id].colors.light, word });
  }, [id, h, w, word]);
  return (
    <canvas
      ref={ref}
      class="bm-mark"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a canvas is the picture
      role="img"
      aria-label={brands.BRANDS[id].word}
      style={{ width: rem(w * h), height: rem((1 + 2 * PAD) * h) }}
    />
  );
}

/** The maker of the part `id`, on its stat card. */
export function MakerOfPart({ id }: { id: string }): JSX.Element | null {
  const maker = BRAND_MOCK ? makerOf(id) : null;
  return maker === null ? null : <MakerMark id={maker} h={20} word />;
}
