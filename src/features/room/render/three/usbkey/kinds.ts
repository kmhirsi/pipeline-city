// What a client key says of its job: the kind (its colour on the key and on its label), the job's number, and the form the key has.
import { formOf } from './dims';
import type { KeySnap } from '@/worker/game/game';
import type { Form } from './types';

/** A kind's colour (sRGB) and its word on the label. The colours are the room's own muted ones, each apart from the others. */
interface Kind {
  tint: string;
  word: string;
}
export const KINDS = {
  log: { tint: '#4a86ad', word: 'LOG' },
  calc: { tint: '#c4922f', word: 'CALC' },
  checksum: { tint: '#4b8a67', word: 'CHECK' },
  scan: { tint: '#8560b4', word: 'SCAN' },
  maths: { tint: '#5159a6', word: 'MATHS' },
  db: { tint: '#b8622f', word: 'DATA' },
  web: { tint: '#259a98', word: 'WEB' },
  secure: { tint: '#a83842', word: 'SECURE' },
  gpu: { tint: '#b0518a', word: 'GPU' },
  npu: { tint: '#7f9f3a', word: 'NPU' },
  hpc: { tint: '#8f97ad', word: 'HPC' },
  other: { tint: '#6f7685', word: 'JOB' },
} as const satisfies Record<string, Kind>;
export type KindId = keyof typeof KINDS;
const isKind = (s: string | undefined): s is KindId => s !== undefined && Object.hasOwn(KINDS, s);
export const KIND_IDS: readonly KindId[] = Object.keys(KINDS).filter((k) => isKind(k));

/** How a key looks: its form, its kind, the job's number on its label. It never changes while the key exists. */
export interface KeyLook {
  form: Form;
  kind: KindId;
  no: number;
}

/** What of a key says how it looks. */
export type KeyFacts = Pick<KeySnap, 'id' | 'type'> & Partial<Pick<KeySnap, 'cls' | 'jobNo'>>;

/** The kind of a key: its own type where that is one (log, scan), else its class (a `page` is a web job). */
function kindOf({ type, cls }: Pick<KeyFacts, 'type' | 'cls'>): KindId {
  if (isKind(type)) {
    return type;
  }
  return isKind(cls) ? cls : 'other';
}

export function lookOf(k: KeyFacts): KeyLook {
  const kind = kindOf(k);
  return { form: formOf(k.id, kind), kind, no: k.jobNo ?? k.id };
}
