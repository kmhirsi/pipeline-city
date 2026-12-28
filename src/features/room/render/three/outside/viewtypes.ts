// What the view out of the window is built and drawn with (`view.ts`).
import type * as threeTypes from 'three';
import type * as detailTypes from './detail';
import type * as focusTypes from './focus';
import type { OutsideView } from './view';
import type { Crop, ScreenBox } from './windowbox';

export interface ViewOptions {
  /** How much of the city is built (`detail.ts`). */
  detail?: detailTypes.CityDetail;
  cuts?: detailTypes.CityCuts;
  /** Build only the quad; the caller runs `build` (`make` does, a step at a time). */
  defer?: boolean;
}

export interface MakeOptions {
  detail: detailTypes.CityDetail;
  /** Runs before each step, told its name and how far along the city is. */
  between: (label: string, share: number) => Promise<void>;
  /** The buildings build first, in slices with `turn` between, while `until` (the baked textures) loads. `first` runs before all: the view has nothing yet. */
  early?: { until: Promise<void>; turn: () => Promise<void>; first?: (view: OutsideView) => void } | undefined;
}

/**
 * A draw's room camera, the multisampling of the frame's scene target, what the eye looks at (none: the city is drawn sharp), and how far the
 * room's eye has opened over its set one (none: 1).
 */
export interface Shot {
  camera: threeTypes.PerspectiveCamera;
  samples: number;
  focus?: focusTypes.Focus | undefined;
  gain?: number | undefined;
}

/** A picture the lens works on, and how soft it makes it. */
export type Focused = focusTypes.Picture & focusTypes.Lens;

/** One draw of the picture: the frame's size (`frame`: with its samples, as a name), whether the eye moved, and the window's box in it. */
export interface Look extends Shot {
  frame: string;
  fw: number;
  fh: number;
  moved: boolean;
  box: ScreenBox;
  crop: Crop;
}
