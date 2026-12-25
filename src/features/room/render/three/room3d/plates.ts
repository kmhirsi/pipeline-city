// The column's plates: the two-gang socket plate, the ISP's wall plate with its tier's lights and its plan's name.
import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { SEG, drum, softBox } from '@/core/render/three/geometry';
import { DECODE_SRGB, rawSrgb } from '@/core/render/three/artlod';
import { mat } from '@/core/render/three/materials';
import { mergeWithin } from '@/core/render/three/merge';
import { seeThrough, tag } from '@/core/render/three/pick';
import { ispPlate } from '@/features/board/render/layout/layout';
import { ROOM_SOCKET, wallPlate } from '@/features/board/render/three/swisssocket3d';
import { NEON } from '../palette';
import type { Build, Rect } from './types';

/** A two-gang Swiss plate: a type 13 recess for each cord's type 12 plug (the plug is the machine's: `Machine3D.buildRoomCords`). */
function socketPlate({ room, g, graphite }: Build): Group {
  const { plate } = g.socket,
    socket = tag(new Group(), 'socket');
  wallPlate(socket, {
    rect: plate,
    outlets: [g.socket.mon, g.socket.pc],
    face: ROOM_SOCKET.face,
    k: ROOM_SOCKET.k,
    look: { plate: graphite, black: mat(0x05_06_08, { roughness: 0.6 }) },
  });
  mergeWithin(socket, { twin: room.envTwin }); // (the plate and its six holes in two draws, every tier)
  return socket;
}

/** The ISP line's tier: five small lights along the wall plate, lit up to the plan's tier. */
function ispDots({ room, R }: Build, plate: Rect): void {
  for (let k = 0; k < 5; k++) {
    const m = new MeshStandardMaterial({ color: 0x13_15_18, emissive: new Color(NEON), emissiveIntensity: 0 });
    const at = { x: plate.x + plate.w * (0.14 + k * 0.18), y: plate.y + plate.h * 0.8 };
    const d = drum({ ...at, z0: 80, z1: 96, r: plate.w * 0.04, sides: SEG.smallDisc }, m);
    room.ispDots.push(m);
    d.name = `isp dot ${k}`;
    R.add(d);
  }
}

/** The plan's name under the lights, small print on the plate (drawn on a canvas when the plan changes). */
function ispText({ room, R }: Build, plate: Rect): void {
  if (typeof document === 'undefined') {
    return;
  }
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const tex = rawSrgb(cv);
  const look = new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false });
  const face = new Mesh(
    new PlaneGeometry(plate.w * 0.84, plate.h * 0.26),
    Object.assign(look, { defines: { ...DECODE_SRGB } }),
  );
  face.position.set(plate.x + plate.w / 2, -(plate.y + plate.h * 0.5), 82);
  room.ispText = { cv, tex, shown: '\u0000' };
  R.add(seeThrough(face));
}

/** The socket plate, the ISP's plate (on the column right of the monitor, where the room's view sees it). */
export function buildPlates(b: Build): void {
  const { R, graphite } = b;
  const socket = socketPlate(b);
  // (the 2D plate is under the desk)
  const plate: Rect = ispPlate();
  const plateBox = tag(softBox(plate, 0, 80, graphite, 30), 'wall');
  ispDots(b, plate);
  ispText(b, plate);
  R.add(socket, plateBox);
}
