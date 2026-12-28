import { autosaveAt, continueGame, damagedSave, exportDamaged, loadGame, previousAt } from '@/app/store';
import { buildMarks } from '@/features/board/ui/heldMarks';
import { savedBuilds } from '@/features/board/ui/savedbuilds';
import { galleryGroups } from '@/features/economy/ui/shop/shopdata';
import { CHALLENGES } from '@/features/sandbox/sim/challenges';
import { saveSummary } from '../logic';
import { openNewGame } from './newGameState';
import { buildOpen, galleryOpen, openSettings } from '../state';

// The rows of the main menu (MainMenu.tsx draws them).

interface MenuRow {
  key: string;
  label: string;
  meta?: string;
  /** The first row, set larger: Continue, or New game when there is no save. */
  hero?: boolean;
  disabled?: boolean;
  /** It starts a game. */
  starts?: boolean;
  /** It opens a screen. */
  opens?: boolean;
  /** Missing: it opens the file dialog, which only the menu's own hidden input can. */
  run?: () => void;
}

/** SPEC §5.1 meta of Build my PC: "no saved builds", "1 saved build" or "3 saved builds". */
const buildsText = (n: number) => (n === 0 ? 'no saved builds' : `${n} saved build${n === 1 ? '' : 's'}`);

/** The marks of the build challenges, once the player has one. */
const marksText = (n: number) => (n === 0 ? '' : `, ${n} of ${CHALLENGES.length} challenges`);

/** SPEC §5.1 meta of Gallery: the live count of parts in the Gallery list ("75 parts"). The list does not change while the page runs, so it is counted once. */
let galleryCount: number | null = null;
const partsText = () => {
  galleryCount ??= galleryGroups().reduce((n, g) => n + g.items.length, 0);
  return `${galleryCount} part${galleryCount === 1 ? '' : 's'}`;
};

type Offer = Parameters<typeof loadGame>[0];

/** Continue, the hero row of a menu with a save. */
const continueRow = (offer: Offer): MenuRow => ({
  key: 'continue',
  label: 'Continue',
  meta: saveSummary(offer, autosaveAt.value, Date.now()),
  hero: true,
  starts: true,
  run: () => {
    continueGame(offer);
  },
});

/** The game that another one took the place of. The two change places. */
const previousRow = (save: Offer): MenuRow => ({
  key: 'previous',
  label: 'Previous save',
  meta: saveSummary(save, previousAt.value, Date.now()),
  starts: true,
  run: () => {
    loadGame(save);
  },
});

/** A save that this version cannot open. */
const DAMAGED: MenuRow = { key: 'damaged', label: 'Damaged save', meta: 'keep it as a file', run: exportDamaged };

/** The two stages that need the 3D world: they say so while it loads. */
const stageRows = (ready: boolean): MenuRow[] => [
  {
    key: 'build',
    label: 'Build my PC',
    meta: ready ? buildsText(savedBuilds().length) + marksText(buildMarks.value.size) : 'after loading',
    disabled: !ready,
    run: () => {
      buildOpen.value = true;
    },
  },
  {
    key: 'gallery',
    label: 'Gallery',
    meta: ready ? partsText() : 'after loading',
    disabled: !ready,
    opens: true,
    run: () => {
      galleryOpen.value = true;
    },
  },
];

/** The menu's rows, from the first to the last. */
export function menuRows(offer: Offer | null, previous: Offer | null, ready: boolean): MenuRow[] {
  return [
    ...(offer ? [continueRow(offer)] : []),
    {
      key: 'new',
      label: 'New game',
      meta: 'Campaign or sandbox',
      hero: !offer,
      opens: true,
      run: () => {
        openNewGame();
      },
    },
    ...stageRows(ready),
    ...(previous ? [previousRow(previous)] : []),
    ...(damagedSave.value === null ? [] : [DAMAGED]),
    { key: 'load', label: 'Load file', meta: 'a save from your disk' },
    {
      key: 'settings',
      label: 'Settings',
      meta: 'picture, sound, keys',
      opens: true,
      run: () => {
        openSettings('menu');
      },
    },
  ];
}
