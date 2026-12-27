import type { VNode } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import { booted } from '@/app/boot';
import { menuUnder } from '@/app/menu/lamps';
import { newGameScreen } from '@/app/menu/titleGame';
import { played } from '@/app/store';
import { MainMenu } from './MainMenu';
import { newGameOpen } from './newGameState';
import { peeking, underScreen } from './underScreen';

// The main menu's layer in the HUD: up while no game is played, over the room of the saved game (`app/menu/titleGame.ts`). It stays in the page while a game
// comes, so the menu fades and the game's HUD comes in as the camera arrives (menu.css). It tells the room when a screen stands over the menu.

/** How long the layer stays after the game shows (ms): its fade (menu.css). */
const STAYS_MS = 700;
/** The game's HUD comes in when the camera is on its way (ms). */
const HUD_IN = { delay: 1100, duration: 1000, easing: 'ease', fill: 'backwards' } as const;

/** Fades the HUD in beside the menu. (Not by a CSS animation: it would take the place of the HUD's own, and those would play again after it.) */
function hudIn(): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  for (const el of document.querySelectorAll('#hud > :not(.mainmenu)')) {
    el.animate([{ opacity: 0 }, {}], HUD_IN);
  }
}

/** The menu shows, or has just gone; `back`: it came back from a game, so the camera brings it. */
function useStays(menu: boolean): { stays: boolean; back: boolean } {
  const [stays, setStays] = useState(menu),
    [back, setBack] = useState(false);
  useLayoutEffect(() => {
    if (menu) {
      setStays(true);
    } else {
      hudIn();
    }
    const t = setTimeout(() => {
      setStays(menu);
      setBack((was) => was || !menu);
    }, STAYS_MS);
    return () => {
      clearTimeout(t);
    };
  }, [menu]);
  return { stays: menu || stays, back };
}

export function MenuLayer(): VNode | null {
  const menu = played.value === null,
    { stays, back } = useStays(menu);
  useSignalEffect(() => {
    menuUnder.value = underScreen.value && !peeking.value;
  });
  useSignalEffect(() => {
    const open = newGameOpen.value;
    // (Start closes the screen and starts the game in one go: the room hears of the game first)
    queueMicrotask(() => {
      newGameScreen(open);
    });
  });
  return stays ? <MainMenu ready={booted.value} gone={!menu} back={back} /> : null;
}
