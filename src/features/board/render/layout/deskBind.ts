/* oxlint-disable import/no-mutable-exports -- live bindings: `placeDesk` reassigns them on each layout tier */
// What stands outside the case: the monitor, the wall and desk props, the network props, and the rear I/O's cable ports.

import * as boardlayout from './boardlayout';
import * as boardBind from './boardBind';
import type * as base from './base';
import * as caseBind from './caseBind';
import { IO_HALF } from './ioPorts';

type Rect = base.Rect;

// ---- monitor (west of the board, big, 16:9 screen) ----
/** The monitor is drawn and laid out at its design size (`MONITOR_D`, its screen `SCREEN_D`) and scaled by this factor: a 27 inch monitor (14,073 units, 612 mm at the machine's 23 units a mm, as every PC part; its 3D body is `monitor3d.ts`) next to the case. */
export const MONITOR_K = 3.82;
/** The monitor's design size: a border of 42 round the screen (7 mm), a chin of 76 under it. */
const MONITOR_D: { w: number; h: number; border: number } = { w: 3684, h: 2143, border: 42 };
/** The monitor's east edge: the gap between it and the case holds the mug, then the cables' trunks by the case's rear wall. */
export const MONITOR_EAST: number = boardlayout.IO_X - 2300;
/** The screen's design size (16:9; a 27 inch picture, 598 x 336 mm). */
const SCREEN_D: { w: number; h: number } = { w: 3600, h: 2025 };
/** Furniture that follows the case tier (the desk top is where the case's feet stand): the feet, the desk slab's thickness and the height of the space under it. */
export const FOOT = 110,
  DESK_SLAB = 340,
  DESK_UNDER = 2800;
/** The desk top is this far under the monitor's lower edge (52 mm): it stands on its foot there. */
export const MON_STAND = 1200;
/** The desk top, and the y where the dark under the desk is complete (no floor is drawn): both follow the case. */
export let DESK_Y = 3610,
  FLOOR_Y: number = 3610 + DESK_SLAB + DESK_UNDER;
/** The monitor stands on its foot on the desk, so it follows the desk (the case tier). */
const MONITOR_W = MONITOR_D.w * MONITOR_K,
  MONITOR_H = MONITOR_D.h * MONITOR_K;
export let MONITOR: Rect = { x: MONITOR_EAST - MONITOR_W, y: -6450, w: MONITOR_W, h: MONITOR_H };
/** The screen on the monitor's rect. */
const screenOn = (m: Rect): Rect => ({
  x: m.x + MONITOR_D.border * MONITOR_K,
  y: m.y + MONITOR_D.border * MONITOR_K,
  w: SCREEN_D.w * MONITOR_K,
  h: SCREEN_D.h * MONITOR_K,
});
export let SCREEN: Rect = screenOn(MONITOR);
/** The mouth of a rear port (ioPorts.ts) as a layout rect, `half` its width each side of its middle. */
function mouthOf(id: string, half: number): Rect {
  const { x, y, w } = boardlayout.ioPort(id);
  return { x, y: y - half, w, h: 2 * half };
}
/** Y of the HDMI port on the rear I/O (the video cable leaves it west, runs down the gap and enters the monitor from below). */
export const VIDEO_Y: number = boardlayout.ioPort('hdmi').y;
/** The monitor's video socket is in its underside, mouth facing down: `y` is the mouth (the plug's nose), `x` its centre. */
export let VIDEO_SOCKET: { x: number; y: number } = { x: 0, y: 0 };
/** The video cable's run under the monitor (y, above its foot) and its vertical run in the gap between the monitor and the case (x). */
export let VIDEO_RUN_Y = 0;
export const VIDEO_TRUNK_X: number = boardlayout.IO_X - 520;
/** The monitor's mains inlet, also in its underside, west of the video socket and over the foot's east end (the mouth). */
export let MONITOR_POWER: { x: number; y: number } = { x: 0, y: 0 };
/** How far east of the monitor's middle its cables leave it: the same on both monitors, whatever their width. */
export const VIDEO_DX = 4100,
  POWER_DX = 2300;

// ---- assembly props: the power button, the USB port (the client keys lie in a heap on the desk: room3d `heap.ts`) ----
/**
 * The clear wall area above the monitor, out of the router's reach and clear of the monitor's top. It follows the monitor (the monitor moves
 * with the desk). The window's top, the ceiling and the world's top keep clear of it.
 */
const TRAY_W = 3700,
  TRAY_H = 2460;
export let TRAY: Rect = { x: 0, y: 0, w: TRAY_W, h: TRAY_H };

/** The USB-A port on the rear I/O panel that keys plug into (its mouth faces west). */
export const USB_PORT: Rect = mouthOf('usb0', IO_HALF.usb.y);
/** HDMI socket on the rear I/O panel (the video plug goes here). */
export const HDMI_PORT: Rect = mouthOf('hdmi', IO_HALF.hdmi.y);

// ---- network props (docs/render/net.md "Network"): the router stands on a shelf above the monitor, the ISP's wall plate is under the desk by the power socket ----
/** Scale of the network props (router, wall plate) against their design size. */
export const NET_K = 1.45;
/** The router is right-aligned to this x on its shelf (its footprint depends on the tier). */
export const ROUTER_EAST: number = MONITOR_EAST - 300;
/** The shelf line the router stands on (above the monitor, so it follows the desk), and the y where the cables turn after leaving their sockets. */
export let SHELF_Y = -2480;
export let ROUTER_SPOT: Rect = {
  x: ROUTER_EAST - 1600 * NET_K,
  y: SHELF_Y - 420 * NET_K,
  w: 1600 * NET_K,
  h: 420 * NET_K,
};
/** The ISP's wall plate of the flat art (`network/render/wallart.ts`), under the desk, and the y of its jack (its bottom edge). The 3D room's plates are `board/render/three/roomwall.ts`. */
const WALL_PLATE_X = boardlayout.IO_X - 2690;
export let WALL_PLATE: Rect = { x: WALL_PLATE_X, y: 0, w: 460 * NET_K, h: 420 * NET_K };
export let WALL_Y = 0;
/** Vertical run of the ethernet cable in the gap between the monitor and the case (west of the PC's power plug and cord; a plugged key is drawn over it). */

/** Onboard ethernet jack on the rear I/O (mouth faces west) and the plug length of an ethernet plug. */

export const ETH0_RECT: Rect = mouthOf('eth', IO_HALF.rj45.y);

/** NIC card geometry: the bracket sits at the board's west edge, the jack pokes out of it (mouth faces west); `i` is the PCIe slot index. */
export const nicY = (i: number): number => {
  const rail = boardBind.PCIE_RAILS[i];
  if (!rail) {
    throw new Error(`no PCIe slot ${i}`);
  }
  return rail.y + 30;
};
export const NIC_BRACKET_X: number = boardlayout.BD_X - 30;
export const nicJack = (i: number): Rect => ({ x: boardlayout.BD_X - 200, y: nicY(i) - 62, w: 170, h: 124 });
/** A graphics card's display port on the rear plate, at the height of its slot (the video cable's plug goes in here instead of the board's HDMI port, `HDMI_PORT`). */
export const gpuPort = (i: number): Rect => ({
  x: HDMI_PORT.x,
  y: nicY(i) - HDMI_PORT.h / 2,
  w: HDMI_PORT.w,
  h: HDMI_PORT.h,
});
/** A NIC's length from the board's west edge: real low-profile cards, 115, 135 and 145 mm (23 units a mm); a server's cards 135, 145 and 149 mm. */
export const NIC_LEN: Record<string, number> = {
  'nic-gbe': 2645,
  'nic-10g': 3105,
  'nic-40g': 3335,
  'nic-server-10g': 3105,
  'nic-server-25g': 3335,
  'nic-server-100g': 3427,
};
export const nicRect = (i: number, visual: string): Rect => ({
  x: nicJack(i).x,
  y: nicY(i) - 98,
  w: boardlayout.BD_X - nicJack(i).x + (NIC_LEN[visual] ?? 1500),
  h: 196,
});

/**
 * Everything the camera should see at once (board, PSU, monitor, cables): the content box, tightly. Its
 * extent is the monitor's column on the west (x -7500) and the case's east wall (x 5260), and the case top (y -3100) to
 * the feet (y 4360). Nothing else in the scene reaches outside it (the device bake uses it as its frame).
 */
export let WORLD: Rect = { x: MONITOR.x - 80, y: -3140, w: 5300 - (MONITOR.x - 80), h: 7540 };
/** Fit margin for the overview (`fit(WORLD, OVERVIEW_MARGIN)`): the content fills the free area, with a small border. */

/** A free area narrower than this (width over height) is a phone held upright: the overview frames the case alone (`overviewFrame`). */
export const PORTRAIT_ASPECT = 0.8;
/**
 * What the overview frames in a free area of this aspect (width over height). A wide or square area gets the whole scene (`WORLD`), down
 * to the foot of the wall plate under the desk (it shows the internet plan and is where the cable goes). A tall one (under
 * `PORTRAIT_ASPECT`) gets the case alone, from its top to the desk: the whole scene would be a thin strip there. The player pans west to
 * the monitor and the key heap (the camera's bounds are the room).
 */
export function overviewFrame(aspect: number): Rect {
  if (aspect < PORTRAIT_ASPECT) {
    const c = caseBind.CASE;
    return { x: c.x - 200, y: c.y - 200, w: c.w + 400, h: DESK_Y - c.y + 400 };
  }
  return { x: WORLD.x, y: WORLD.y, w: WORLD.w, h: Math.max(WORLD.h, WALL_PLATE.y + WALL_PLATE.h + 200 - WORLD.y) };
}

/**
 * What the far board texture covers: the board and its rear I/O plate (the plate stands in the case's west wall, outside the board's own
 * rectangle), `pad` around both. Without the plate the far view lost the back panel and the ports the plugs go into.
 */
export function boardBakeFrame(bd: Rect, io: Rect, pad = 40): Rect {
  const x0 = Math.min(bd.x, io.x) - pad,
    y0 = Math.min(bd.y, io.y) - pad,
    x1 = Math.max(bd.x + bd.w, io.x + io.w) + pad,
    y1 = Math.max(bd.y + bd.h, io.y + io.h) + pad;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The monitor stands on the desk; its sockets are in its underside. */
function placeMonitor(): void {
  MONITOR = { x: MONITOR_EAST - MONITOR_W, y: DESK_Y - MON_STAND - MONITOR_H, w: MONITOR_W, h: MONITOR_H };
  SCREEN = screenOn(MONITOR);
  const cx = MONITOR.x + MONITOR_W / 2,
    by = MONITOR.y + MONITOR.h;
  VIDEO_SOCKET = { x: cx + VIDEO_DX, y: by }; // where the cable comes out from behind the bezel (its end is built into the monitor)
  VIDEO_RUN_Y = by + 700;
  MONITOR_POWER = { x: cx + POWER_DX, y: by }; // where its cord comes out from behind the monitor (built in as well)
}

/** The wall area over the monitor, the router and the plates follow the monitor and the floor. */
function placeProps(): void {
  TRAY = { x: MONITOR.x + 1700, y: MONITOR.y - 2800, w: TRAY_W, h: TRAY_H };
  SHELF_Y = MONITOR.y - 560;
  ROUTER_SPOT = { x: ROUTER_EAST - 1600 * NET_K, y: SHELF_Y - 420 * NET_K, w: 1600 * NET_K, h: 420 * NET_K };
  WALL_PLATE = { x: WALL_PLATE_X, y: FLOOR_Y - 1750, w: 460 * NET_K, h: 420 * NET_K };
  WALL_Y = WALL_PLATE.y + WALL_PLATE.h;
}

/** The desk top is where the case's feet stand; the monitor, the wall area over it, the router and the plates all follow it. */
export function placeDesk({ ce, top, bottom }: caseBind.CaseEdges): void {
  DESK_Y = bottom + FOOT;
  FLOOR_Y = DESK_Y + DESK_SLAB + DESK_UNDER;
  placeMonitor();
  placeProps();
  const wx = MONITOR.x - 120,
    wy = Math.min(top - 40, ROUTER_SPOT.y - 60, TRAY.y - 80);
  WORLD = { x: wx, y: wy, w: ce + 40 - wx, h: bottom + 150 - wy };
}
