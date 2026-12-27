// The types of client as the laptop tells of them, and the rivals who also serve them.

import { JOB_CLASSES } from '../../economy/sim/levels';
import { CLIENT_PORTS, clientTypeOf } from '../../network/sim/ports';
import { MARKET } from './config';
import type { ClientType, RivalId } from './types';

/** The types of client, in the order of the router's port table (`network/sim/ports.ts`, which also says who sends which class of job). */
export const TYPE_IDS: readonly ClientType[] = CLIENT_PORTS.map((p) => p.id);

/** The same types in the order the screens show them: as the levels bring them. */
export const SHOWN_TYPES: readonly ClientType[] = ['everyday', 'maths', 'data', 'web', 'secure', 'compute'];

interface ClientTypeDef {
  name: string;
  /** What these clients want from a PC, after "They want". */
  wants: string;
}

export const CLIENT_TYPES: Readonly<Record<ClientType, ClientTypeDef>> = {
  everyday: { name: 'Everyday', wants: 'a balanced PC' },
  maths: { name: 'Calculation', wants: 'a maths coprocessor and a fast CPU' },
  data: { name: 'Data', wants: 'more memory, a fast drive and a fast network port' },
  web: { name: 'Web', wants: 'a fast internet plan and network port' },
  secure: { name: 'Secure', wants: 'a security module and ECC memory' },
  compute: { name: 'Compute', wants: 'a graphics card and many cores' },
};

/** The type of client that sends a class of job, by the port table (a class nobody claims counts as everyday work). */
export const typeOfClass = (cls: string): ClientType => clientTypeOf(cls);

/** The level that brings the first job of a type (contracts aside: they do not arrive by themselves). */
export const typeLevel = (type: ClientType): number =>
  Math.min(...JOB_CLASSES.filter((c) => c.contract !== true && clientTypeOf(c.id) === type).map((c) => c.firstLevel));

/** A record with one value for each type. */
export const eachType = <T>(make: (type: ClientType) => T): Record<ClientType, T> => ({
  everyday: make('everyday'),
  data: make('data'),
  web: make('web'),
  secure: make('secure'),
  compute: make('compute'),
  maths: make('maths'),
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
    part: { everyday: 0.54, data: 0.14, web: 0.17, secure: 0.06, compute: 0.06, maths: 0.16 },
  },
  quick: {
    name: 'Quickstep Nine',
    why: 'speed',
    answer: 'cut',
    part: { everyday: 0.17, data: 0.23, web: 0.56, secure: 0.1, compute: 0.17, maths: 0.42 },
  },
  barnaby: {
    name: 'Old Barnaby',
    why: 'known name',
    answer: 'ad',
    part: { everyday: 0.19, data: 0.53, web: 0.2, secure: 0.64, compute: 0.17, maths: 0.26 },
  },
  moth: {
    name: 'Moth & Lamp',
    why: 'big machines',
    answer: 'ad',
    part: { everyday: 0.1, data: 0.1, web: 0.07, secure: 0.2, compute: 0.6, maths: 0.16 },
  },
};

/** A rival's pull in a type before it moves. */
export const rivalPull = (rival: RivalId, type: ClientType): number => MARKET.rivals * RIVALS[rival].part[type];
