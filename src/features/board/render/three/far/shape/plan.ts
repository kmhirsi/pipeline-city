// What each body becomes in the far PC (docs/render/farpc.md "The shape"): a plain box, a body of its own with fewer triangles, or only a part of the picture on
// the box it sits on.
import { at, axisOf, FAN_LAMP, sides, signOf, wayAt, WAYS } from './types';
import type * as types from './types';
import { isHoop, isSpark, sparkAt } from './lights';
import type * as soupTypes from './soup';

type Body = soupTypes.Body;

/** A body whose largest side is under this (units: 9 mm) is only a picture. */
const SPECK = 170;
/** A body whose largest side is under this is a box. */
const SMALL = 700;
/** A body whose least side is under this share of its next is a sheet. */
const THIN = 0.12,
  RIM = 0.03;
/** A plate with a rim has its least side under this share of its next, and covers this much of its box. */
const TRAY = 0.2,
  WHOLE = 0.7;
/** A body is a solid box when each of its box's faces is covered this far, and this far out: a case is hollow, a card's shroud is not. */
const COVER = 0.55;
/** A body no thicker than this that lies on a box is a picture on it; a wide one (`HELD`) no thicker than the second. */
const FLAT = 100,
  FLATTER = 50;
/** How far off a box a body can be and still lie on it. */
const NEAR = 40;
/** A light is a bar when its width is under this share of its length. */
const BAR = 0.2;
/** A face of a box with a side under this is not made (a light's: the second). */
const EDGE = 26,
  LIT = 8;

/** One face of a box. */
export interface Face {
  body: Body;
  way: types.Way;
  /** Where it lies on the way's axis, and its ends on the way's side axes. */
  plane: number;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** How deep the body goes behind it. */
  deep: number;
  /** It is a light: it has a picture of its own. */
  light: boolean;
  /** Its picture has no holes: a light, or a plate whose vents show the dark behind them. */
  shut: boolean;
}

export interface Plan {
  faces: Face[];
  fine: Body[];
  /** Lit rings. */
  hoops: Body[];
  /** Bodies that are a picture, and the box each lies on (null: whatever is behind it). */
  paint: Map<Body, Body | null>;
  /** The bodies of each rotor. */
  rotors: Body[][];
}

const size = (b: Body, a: number): number => at(b.hi, a) - at(b.lo, a);

/** The sides of a body's box, least first. */
function sorted(b: Body): [number, number, number] {
  const [x = 0, y = 0, z = 0] = [size(b, 0), size(b, 1), size(b, 2)].toSorted((p, q) => p - q);
  return [x, y, z];
}

/** How much of the face of its box a body covers on a way. */
function cover(b: Body, way: types.Way): number {
  const [p, q] = sides(way);
  return at(b.ways, way) / Math.max(1, size(b, p) * size(b, q));
}

/** The axis that a body is thinnest on. */
function thinOf(b: Body): number {
  let thin = 0;
  for (let a = 1; a < 3; a++) {
    thin = size(b, a) < size(b, thin) ? a : thin;
  }
  return thin;
}

/** Is it a flat thing (the wall of a short tube is thin too, but looks only sideways)? */
const isSheet = (b: Body): boolean =>
  sorted(b)[0] < THIN * sorted(b)[1] && Math.max(...[false, true].map((low) => cover(b, wayAt(thinOf(b), low)))) > RIM;

/** Is it a plate with a bent rim, seen from both sides (the bracket of a card)? Its vents are in its picture: with fewer triangles they would grow together. */
const isTray = (b: Body): boolean =>
  sorted(b)[0] < TRAY * sorted(b)[1] && [false, true].every((low) => cover(b, wayAt(thinOf(b), low)) > WHOLE);

/** Does its box stand for the body: is it small, or does it fill its box? */
const isSolid = (b: Body): boolean =>
  b.fins !== undefined ||
  isTray(b) ||
  (b.crossed !== true && sorted(b)[2] < SMALL) ||
  WAYS.every((w) => cover(b, w) > COVER);

/** A sheet with holes, or a frame, does not hold a picture as wide as this: it would show in the hole. */
const HELD = 1000;

/** Can a picture of `b` lie on the box: is it whole there? */
const isWhole = (b: Body, host: Body): boolean =>
  sorted(b)[2] < HELD || !isSheet(host) || Math.max(...WAYS.map((w) => cover(host, w))) > 0.9;

/** The way that most of a body looks. */
function broad(b: Body): types.Way {
  let most: types.Way = 0;
  for (const w of WAYS) {
    most = at(b.ways, w) > at(b.ways, most) ? w : most;
  }
  return most;
}

/** Does the box look some way that the body does most? (A picture on a sheet with one side shows from there alone.) */
const facesAs = (b: Body, host: Body): boolean =>
  WAYS.some((w) => at(b.ways, w) > 0.9 * at(b.ways, broad(b)) && at(host.ways, w) > 0);

const inside = (b: Body, host: Body): boolean =>
  [0, 1, 2].every((a) => at(b.lo, a) >= at(host.lo, a) - 1 && at(b.hi, a) <= at(host.hi, a) + 1);

/** Is `b` flat on the box `host`, or in it? */
function liesOn(b: Body, host: Body): boolean {
  const flat = sorted(b)[2] < HELD ? FLAT : FLATTER,
    thin = thinOf(b);
  for (let a = 0; a < 3; a++) {
    const over = a === thin ? flat : NEAR;
    if (at(b.lo, a) < at(host.lo, a) - over || at(b.hi, a) > at(host.hi, a) + over) {
      return false;
    }
  }
  return size(b, thin) <= flat || inside(b, host);
}

/** The faces of a body's box: each way that some of it looks. */
function facesOf(body: Body, { both, light }: { both: boolean; light: boolean }): Face[] {
  const out: Face[] = [],
    edge = light ? LIT : EDGE;
  for (const way of WAYS) {
    const a = axisOf(way),
      [p, q] = sides(way),
      area = at(body.ways, way) + (both ? at(body.ways, way ^ 1) : 0);
    if (Math.min(size(body, p), size(body, q)) < edge || area < 0.04 * size(body, p) * size(body, q)) {
      continue;
    }
    out.push({
      body,
      way,
      plane: signOf(way) > 0 ? at(body.hi, a) : at(body.lo, a),
      u0: at(body.lo, p),
      v0: at(body.lo, q),
      u1: at(body.hi, p),
      v1: at(body.hi, q),
      deep: size(body, a),
      light,
      shut: light || (isTray(body) && !isSheet(body)),
    });
  }
  return out;
}

/** A long thin light: at a hair's width it still draws a line, which a picture of it would lose. */
const isBar = (b: Body): boolean =>
  sorted(b)[2] > SPECK && sorted(b)[1] < BAR * sorted(b)[2] && cover(b, broad(b)) > COVER;

/** A lamp that never goes in another body's picture: the front's (the fans' rings may). */
const isOwn = (lamp: number): boolean => lamp > 0 && lamp < FAN_LAMP;

/** The one face of a small light (its sides hang on it: `pieces.ts`). */
function sparkFace(body: Body, host: Body | undefined): Face {
  const { way, plane } = sparkAt(body, host),
    [p, q] = sides(way),
    ends = { u0: at(body.lo, p), v0: at(body.lo, q), u1: at(body.hi, p), v1: at(body.hi, q) };
  return { body, way, plane, ...ends, deep: size(body, axisOf(way)), light: true, shut: true };
}

/** What light a part gives: any, one that is a small lamp or a ring if its shape is (`own`), and one that is never in another body's picture. */
function lightOf(b: Body, part: types.ShapePart | undefined): { lit: boolean; own: boolean; lamp: boolean } {
  const lit = part?.lit === true,
    lamp = isOwn(part?.lamp ?? 0) || (lit && isBar(b));
  return { lit, lamp, own: !lamp && (lit || part?.dots === true) };
}

/** Puts a light that keeps a shape of its own in the plan: a ring, or a small one on its `host`. False: it is neither. */
function tookLight(
  out: Plan,
  soup: soupTypes.Soup,
  { b, lit, host }: { b: Body; lit: boolean; host: Body | undefined },
): boolean {
  if (lit && isHoop(soup, b)) {
    out.hoops.push(b);
    return true;
  }
  if (isSpark(b)) {
    out.faces.push(sparkFace(b, host));
    return true;
  }
  return false;
}

/** What each body becomes. */
export function planOf(soup: soupTypes.Soup, job: Pick<types.ShapeJob, 'parts' | 'rotors'>): Plan {
  const { bodies } = soup,
    out: Plan = { faces: [], fine: [], hoops: [], paint: new Map(), rotors: job.rotors.map(() => []) },
    hosts: Body[] = [],
    big = bodies.toSorted((a, b) => b.area - a.area);
  for (const b of big) {
    const part = job.parts[b.part],
      { lit, lamp, own } = lightOf(b, part),
      box = lamp || isSheet(b) || isSolid(b),
      host = lamp ? undefined : hosts.find((h) => liesOn(b, h) && isWhole(b, h) && facesAs(b, h));
    if (part && part.rotor >= 0) {
      out.rotors[part.rotor]?.push(b);
      continue;
    }
    if (own && tookLight(out, soup, { b, lit, host })) {
      continue;
    }
    if (host || (!lamp && sorted(b)[2] < SPECK)) {
      out.paint.set(b, host ?? null);
    } else if (box) {
      out.faces.push(...facesOf(b, { both: part?.both === true, light: lamp }));
      if (!lamp) {
        hosts.push(b);
      }
    } else {
      out.fine.push(b);
    }
  }
  return out;
}

/** A body that covers less of its box than this from above is open: a brace of crossed bars. */
const OPEN = 0.3;

/**
 * The open bodies that stand on a level face. A player looks along such a face: of a bar on it he sees the dark side, and its top is a line under a pixel. A picture from
 * above would show the top alone, as bright as the face.
 */
export const barsOn = ({ paint }: Plan): Set<Body> =>
  new Set([...paint].flatMap(([b, host]) => (host && at(b.lo, 1) > at(host.hi, 1) && cover(b, 2) < OPEN ? [b] : [])));

/** Is the body thin and bent (a cable, a hose): little surface for its box? */
export const isString = (b: Body): boolean => {
  const [x, y, z] = sorted(b);
  return b.area < 0.24 * (x * y + y * z + z * x);
};
