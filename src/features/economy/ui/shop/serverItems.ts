// A server's own parts as the Gallery and the shop's pictures list them, after the PC's of the same kind (shopdata.ts `galleryGroups`), and the boards of both.
import { ALL_PC_BOARDS, SERVER_SPECS, formOf } from '@/features/board/sim/specs';
import { SERVER_BOARDS } from '@/features/board/sim/serverTakes';

/** One tile: the part's id, its name, a word for what it is. */
interface ServerItem {
  id: string;
  name: string;
  note: string;
  tier: number;
}

/** The server's parts of a kind. */
export const serverItems = (kind: string): ServerItem[] =>
  SERVER_SPECS.filter((s) => s.kind === kind).map((s) => ({
    id: s.id,
    name: s.name,
    note: 'for a server',
    tier: s.tier,
  }));

/** Every board: the PC's by size (one of another maker shows the tier of its size), then the server's. */
export const boardItems = (): ServerItem[] => [
  ...ALL_PC_BOARDS.map(({ tier, name }) => ({ id: `board${tier}`, name, note: 'motherboard', tier: formOf(tier) })),
  ...SERVER_BOARDS.map(({ tier, name }) => ({ id: `board${tier}`, name, note: 'server board', tier })),
];
