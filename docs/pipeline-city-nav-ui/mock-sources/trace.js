// The traces of a page: lines with 45 degree corners, drawn in one SVG over the stage.
// A lit trace joins the thing the player works with to its panel. `box()` reads where an element is.
const NS = 'http://www.w3.org/2000/svg';
let svg;
const root = () => {
  if (!svg) {
    svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'traces');
    svg.setAttribute('viewBox', '0 0 1920 1080');
    document.querySelector('.stage').append(svg);
  }
  return svg;
};
const add = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  root().append(el);
  return el;
};
// A trace through waypoints. Each corner becomes a 45 degree cut of `leg` px on both sides.
globalThis.trace = (pts, on = false, leg = 24) => {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const a = Math.hypot(x - px, y - py);
    const b = Math.hypot(nx - x, ny - y);
    const k = Math.min(leg, a / 2, b / 2);
    out.push([x - ((x - px) / a) * k, y - ((y - py) / a) * k], [x + ((nx - x) / b) * k, y + ((ny - y) / b) * k]);
  }
  out.push(pts.at(-1));
  return add('polyline', { points: out.map((p) => p.map((n) => Math.round(n * 2) / 2).join(',')).join(' '), class: on ? 'on' : '' });
};
// A via or a pad: a small square on a trace.
globalThis.via = (x, y, on = false, s = 6) => add('rect', { x: x - s / 2, y: y - s / 2, width: s, height: s, class: on ? 'on' : '' });
globalThis.box = (sel) => {
  const r = (typeof sel === 'string' ? document.querySelector(sel) : sel).getBoundingClientRect();
  return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 };
};
// Run after the fonts are in, so the boxes are final.
globalThis.whenReady = (fn) => document.fonts.ready.then(fn);
