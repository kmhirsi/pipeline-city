// The shop's effects: the jump to a focused item and the keyboard.

import { useEffect } from 'preact/hooks';
import { highlight } from '@/app/interaction';
import type { Snapshot } from '@/worker/game/game';
import { closeShop, shopFocus } from '@/core/ui/state';
import { kindOf, sideOfPart } from './picker';
import type * as pickerTypes from './picker';
import type * as shopData from './shopdata';
import { comparing, newCategory, newVisit } from './choice/state';
import { countKey } from './own/buyCount';

/** The part that the guide's step asks to buy. */
const askedPart = (): string | null => highlight.value.find((x) => x.startsWith('buy:'))?.slice('buy:'.length) ?? null;

/** Opens the shop at a part or a category. */
function useJump(open: boolean, focus: string | null, jump: (to: string) => void): void {
  useEffect(() => {
    if (open && focus !== null && focus !== '') {
      jump(focus);
      shopFocus.value = null;
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new focus jumps: a new snapshot must not move the player's pick
  }, [open, focus]);
}

export function useShopFocus(opts: {
  open: boolean;
  focus: string | null;
  s: Snapshot;
  all: ReturnType<typeof shopData.shopFor>;
  setKind: (k: shopData.ShopKind | null) => void;
  setPicked: (id: string | null) => void;
  setSide: (side: pickerTypes.ShopSide | null) => void;
}): void {
  const { open, focus, s, all, setKind, setPicked, setSide } = opts;
  useEffect(() => {
    // (each visit begins with the parts of the machine in view)
    if (!open) {
      setSide(null);
      newVisit();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the setter keeps its meaning
  }, [open]);
  const jump = (to: string): void => {
    // (a category's name opens it at its first part)
    const whole = all.find((x) => x.kind === to),
      k = whole?.kind ?? kindOf(to, s);
    if (!whole && !all.some((x) => x.items.some((i) => i.specId === to))) {
      setSide(sideOfPart(to));
    }
    newCategory();
    setKind(all.find((x) => x.kind === k)?.kind ?? null);
    setPicked(whole ? null : to);
  };
  // (what the player pressed goes before what the guide asks for)
  useJump(open, askedPart(), jump);
  useJump(open, focus, jump);
}

export function useShopKeys(opts: {
  open: boolean;
  view3d: boolean;
  shown: string | null;
  flat: string[];
  setView3d: (v: boolean) => void;
  setPicked: (id: string) => void;
}): void {
  const { open, view3d, shown, flat, setView3d, setPicked } = opts;
  useEffect(() => {
    if (!open) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- noImplicitReturns needs the value
      return undefined;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (comparing.value) {
          comparing.value = false;
        } else if (view3d) {
          setView3d(false);
        } else {
          closeShop();
        }
        return;
      }
      if (countKey(e.key)) {
        return;
      }
      const step = arrowStep(e.key);
      if (!step || flat.length === 0) {
        return;
      }
      e.preventDefault();
      const i = Math.max(0, flat.indexOf(shown ?? ''));
      const next = flat[(i + step + flat.length) % flat.length];
      if (next !== undefined) {
        setPicked(next);
      }
    };
    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `flat` is a new array each render: its joined ids say when it changed, and the setters keep their meaning
  }, [open, view3d, shown, flat.join(',')]);
}

function arrowStep(key: string): number {
  if (key === 'ArrowRight' || key === 'ArrowDown') {
    return 1;
  }
  if (key === 'ArrowLeft' || key === 'ArrowUp') {
    return -1;
  }
  return 0;
}
