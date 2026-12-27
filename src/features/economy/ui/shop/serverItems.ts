// A server's own parts as the Gallery and the shop's pictures list them, after the PC's of the same kind (shopdata.ts `galleryGroups`).
import { SERVER_SPECS } from '@/features/board/sim/specs';
import { SERVER_BOARDS } from '@/features/board/sim/serverTakes';

/** One tile: the part's id, its name, a word for what it is. */
interface ServerItem {
  id: string;
  name: string;
  note: string;
  tier: number;
}

/** The server's parts of a kind. A processor joins when it has a model of its own. */
export const serverItems = (kind: string): ServerItem[] =>
  SERVER_SPECS.filter((s) => s.kind === kind && s.kind !== 'cpu').map((s) => ({
    id: s.id,
    name: s.name,
    note: 'for a server',
    tier: s.tier,
  }));

export const serverBoardItems = (): ServerItem[] =>
  SERVER_BOARDS.map((b) => ({ id: `board${b.tier}`, name: b.name, note: 'server board', tier: b.tier }));
