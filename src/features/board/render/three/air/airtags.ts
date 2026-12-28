// Air tags: short words pinned to 3D points, drawn as light DOM pills over the canvas.
// DOM text stays sharp at any zoom and costs no extra draw calls.
import * as THREE from 'three';
import { viewInset } from '@/app/hover';
import { must } from '@/core/render/must';
import * as tagPill from './tagPill';
import * as tagPlace from './tagPlace';
import { CSS, STYLE_ID } from './tagStyle';
import type { AirTag, TagView } from './tagTypes';

export type { AirTag, TagView } from './tagTypes';

/** Size guess for when the DOM cannot measure (jsdom, or a pill that is hidden). */
const EST_CHAR_W = 8,
  EST_H = 20;
interface PillNode {
  el: HTMLDivElement;
  key: string; // what was last written, so unchanged text is not written again
  label: number; // character count, for the size guess
  visible: boolean;
  left: number;
  top: number;
  w: number;
  h: number;
}
/** A shown pill and the screen point its tag hangs from. */
interface Live {
  node: PillNode;
  tag: AirTag;
  x: number;
  y: number;
}

export class AirTags3D {
  private readonly host: HTMLElement | null;
  private readonly ndc = new THREE.Vector3();
  private nodes: PillNode[] = [];
  private items: readonly AirTag[] = [];
  private shown = true;
  private disposed = false;

  constructor(host?: HTMLElement) {
    if (typeof document === 'undefined') {
      this.host = null;
      return;
    }
    // In the element of the canvas: over the picture, and under every window of the HUD.
    // oxlint-disable-next-line unicorn/prefer-query-selector -- the tests' fake document has no querySelector
    this.host = host ?? document.getElementById('board') ?? document.body;
    // One style element per page, however many instances exist.
    // oxlint-disable-next-line unicorn/prefer-query-selector -- the same lookup as before: the tests' fake document has no querySelector
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      // oxlint-disable-next-line unicorn/prefer-dom-node-append -- the tests' fake DOM has appendChild only
      document.head.appendChild(st);
    }
  }

  /** Replace the words. */
  set(tags: readonly AirTag[]): void {
    const { host } = this;
    if (!host || this.disposed) {
      return;
    }
    this.items = tags;
    // Grow the pool here. frame() hides the spare pills.
    while (this.nodes.length < this.items.length) {
      this.nodes.push(makePill(host));
    }
  }

  /** Per frame: project every tag through `cam`, place its pill, keep it inside `view`, and push overlaps apart. */
  frame(cam: THREE.PerspectiveCamera, view: TagView): void {
    if (!this.host || this.disposed) {
      return;
    }
    cam.updateMatrixWorld();
    // Projection needs the inverse view matrix. Setting it here means no renderer is needed.
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    // First write all the words, then read the sizes and place the pills.
    layout(this.project(cam, view), view);
  }

  /** Per frame: the pills over the canvas `dom`, under the HUD's bar and beside the open drawer (a word may not lie over them); `on` false: none shows. */
  over(cam: THREE.PerspectiveCamera, dom: HTMLElement | null, on = true): void {
    this.show(on);
    if (on && dom) {
      const { left, top, width, height } = dom.getBoundingClientRect(),
        inset = viewInset.peek();
      this.frame(cam, { left, top, width, height, minTop: inset.top, maxRight: left + width - inset.right });
    }
  }

  /** False hides every pill now.Set and frame then do nothing visible. */
  show(on: boolean): void {
    this.shown = on;
    if (!on) {
      for (const n of this.nodes) {
        setVisible(n, false);
      }
    }
  }

  /** The pills' current boxes in CSS px, for tests. */
  boxes(): { id: string; left: number; top: number; width: number; height: number; visible: boolean }[] {
    return this.items.map((tag, i) => {
      const n = must(this.nodes[i], 'tag pill');
      return { id: tag.id, left: n.left, top: n.top, width: n.w, height: n.h, visible: n.visible };
    });
  }

  dispose(): void {
    for (const n of this.nodes) {
      n.el.remove();
    }
    this.nodes = [];
    this.items = [];
    this.disposed = true;
  }

  /** Show the pills whose points are before the camera, with their words, and hide the rest. */
  private project(cam: THREE.PerspectiveCamera, view: TagView): Live[] {
    const live: Live[] = [];
    for (let i = 0; i < this.items.length; i++) {
      const tag = must(this.items[i], 'tag');
      const node = must(this.nodes[i], 'tag pill');
      const { at } = tag;
      const ndc = this.ndc.set(at[0], at[1], at[2]).project(cam);
      const x = view.left + (ndc.x * 0.5 + 0.5) * view.width;
      // A z above 1 means the point is behind the camera.
      if (!this.shown || ndc.z > 1 || x > (view.maxRight ?? Infinity)) {
        setVisible(node, false);
        continue;
      }
      setVisible(node, true);
      writeText(node, tag);
      live.push({ node, tag, x, y: view.top + (-ndc.y * 0.5 + 0.5) * view.height });
    }
    for (let i = this.items.length; i < this.nodes.length; i++) {
      setVisible(must(this.nodes[i], 'tag pill'), false);
    }
    return live;
  }
}

/** Read the pills' sizes and place them, kept inside `view` and apart. */
function layout(live: readonly Live[], view: TagView): void {
  const placed: tagPlace.Box[] = [],
    byId = new Map<string, tagPlace.Box>();
  for (const { node, tag, x, y } of live) {
    const w = node.el.offsetWidth || node.label * EST_CHAR_W;
    const h = node.el.offsetHeight || EST_H;
    const { id, anchor = 'c', under } = tag;
    const ref = under === undefined || under === '' ? undefined : byId.get(under);
    const box = tagPlace.placePill({ x, y, w, h, anchor }, ref, { view, placed });
    placed.push(box);
    byId.set(id, box);
    place(node, box, { w, h });
  }
}

function makePill(host: HTMLElement): PillNode {
  const el = document.createElement('div');
  el.className = 'airtag';
  el.style.display = 'none';
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- the tests' fake DOM has appendChild only
  host.appendChild(el);
  return { el, key: '', label: 0, visible: false, left: Number.NaN, top: Number.NaN, w: 0, h: 0 };
}

function setVisible(node: PillNode, on: boolean): void {
  if (node.visible === on) {
    return;
  }
  node.visible = on;
  node.el.style.display = on ? '' : 'none';
}

function writeText(node: PillNode, tag: AirTag): void {
  const key = tagPill.keyOf(tag);
  if (key === node.key) {
    return;
  }
  node.key = key;
  node.label = tagPill.fillPill(node.el, tag);
}

function place(node: PillNode, box: tagPlace.Box, size: { w: number; h: number }): void {
  node.w = size.w;
  node.h = size.h;
  // Write only when a position moved. Whole pixels keep the DOM steady.
  const l = Math.round(box.l);
  const t = Math.round(box.t);
  if (l !== node.left) {
    node.left = l;
    node.el.style.left = `${l}px`;
  }
  if (t !== node.top) {
    node.top = t;
    node.el.style.top = `${t}px`;
  }
}
