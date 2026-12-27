// The five types of client and the rivals: who sends which class of job, and who else serves them.

import { JOB_CLASSES } from '../../economy/sim/levels';
import type { JobClassId } from '../../economy/sim/levelsClasses';
import { MARKET } from './config';
import type { ClientType, RivalId } from './types';

export const TYPE_IDS = ['everyday', 'data', 'web', 'secure', 'compute'] as const satisfies readonly ClientType[];

interface ClientTypeDef {
  name: string;
  /** What these clients want from a PC, after "They want". */
  wants: string;
  classes: readonly JobClassId[];
}

export const CLIENT_TYPES: Readonly<Record<ClientType, ClientTypeDef>> = {
  everyday: { name: 'Everyday', wants: 'a balanced PC', classes: ['cli', 'scan'] },
  data: { name: 'Data', wants: 'more memory and a fast drive', classes: ['db', 'cloud'] },
  web: { name: 'Web', wants: 'a fast internet plan', classes: ['web'] },
  secure: { name: 'Secure', wants: 'a security module and ECC memory', classes: ['secure'] },
  compute: { name: 'Compute', wants: 'a graphics card and many cores', classes: ['gpu', 'npu', 'hpc'] },
};

/** The type of client that sends a class of job (a class nobody claims counts as everyday work). */
export const typeOfClass = (cls: string): ClientType =>
  TYPE_IDS.find((t) => CLIENT_TYPES[t].classes.some((c) => c === cls)) ?? 'everyday';

/** The level that brings the first job of a type (contracts aside: they do not arrive by themselves). */
export const typeLevel = (type: ClientType): number =>
  Math.min(...JOB_CLASSES.filter((c) => c.contract !== true && typeOfClass(c.id) === type).map((c) => c.firstLevel));

/** A record with one value for each type. */
export const eachType = <T>(make: (type: ClientType) => T): Record<ClientType, T> => ({
  everyday: make('everyday'),
  data: make('data'),
  web: make('web'),
  secure: make('secure'),
  compute: make('compute'),
});

export const RIVAL_IDS = ['tin', 'quick', 'barnaby', 'moth'] as const satisfies readonly RivalId[];

interface RivalDef {
  name: string;
  /** Why clients go there. */
  why: string;
  /** How it answers a loss: a lower price, or a campaign. */
  answer: 'cut' | 'ad';
  /** Its part of the rivals' pull, by type (the parts of a type add up to 1). */
  part: Readonly<Record<ClientType, number>>;
}

export const RIVALS: Readonly<Record<RivalId, RivalDef>> = {
  tin: {
    name: 'Tin Roof',
    why: 'low price',
    answer: 'cut',
    part: { everyday: 0.54, data: 0.14, web: 0.17, secure: 0.06, compute: 0.06 },
  },
  quick: {
    name: 'Quickstep Nine',
    why: 'speed',
    answer: 'cut',
    part: { everyday: 0.17, data: 0.23, web: 0.56, secure: 0.1, compute: 0.17 },
  },
  barnaby: {
    name: 'Old Barnaby',
    why: 'known name',
    answer: 'ad',
    part: { everyday: 0.19, data: 0.53, web: 0.2, secure: 0.64, compute: 0.17 },
  },
  moth: {
    name: 'Moth & Lamp',
    why: 'big machines',
    answer: 'ad',
    part: { everyday: 0.1, data: 0.1, web: 0.07, secure: 0.2, compute: 0.6 },
  },
};

/** A rival's pull in a type before it moves. */
export const rivalPull = (rival: RivalId, type: ClientType): number => MARKET.rivals * RIVALS[rival].part[type];
