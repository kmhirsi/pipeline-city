// Variant A shell: the islands every in-game mock shares. A page sets `window.HUD = {...}` to change the values.
const h = {
  cash: '$600',
  rep: '0',
  watts: '0',
  bill: '$0.00',
  led: '',
  machine: 'Off',
  level: '1',
  levelName: 'Garage Bench',
  goal: 'Clients',
  done: 0,
  of: 3,
  day: 'Day 1',
  time: '14:32',
  speed: '1×',
  paused: false,
  view: 'room',
  dock: '',
  lens: '',
  badges: { parts: '4' },
  hot: '',
  ...globalThis.HUD,
};
const pips = (on, n, cls = '') =>
  `<span class="pips ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`;
globalThis.pips = pips;
const dock = [
  ['parts', 'box', 'Parts'],
  ['shop', 'cart', 'Shop'],
  ['jobs', 'jobs', 'Jobs'],
  ['machine', 'gauge', 'Machine'],
  ['almanac', 'book', 'Almanac'],
];
const views = [
  ['room', 'room', 'Room', 'R'],
  ['case', 'case', 'Case', ''],
  ['board', 'board', 'Board', 'B'],
  ['chip', 'cpu', 'Chip', 'F'],
];
const lenses = [
  ['power', 'bolt', 'Power', 'P'],
  ['air', 'wind', 'Airflow', 'A'],
  ['net', 'net', 'Network', 'N'],
];
const speeds = ['1×', '2×', '4×', '8×', '12×'];
const html = `
<div class="isle" style="left:20px;top:20px">
  <div class="stat"><span class="lab">Cash</span><span class="v">${h.cash}</span></div>
  <div class="stat"><span class="lab">Reputation</span><span class="v"><i data-i="star" class="gold"></i>${h.rep}</span></div>
  <div class="stat"><span class="lab">Power</span><span class="v">${h.watts}<small>W</small><small style="margin-left:6px;color:var(--ink-4)">${h.bill}/day</small></span></div>
  <div class="stat"><span class="lab">Machine</span><span class="t"><i class="led ${h.led}"></i>${h.machine}</span></div>
</div>
<div class="isle lvl">
  <div class="lvl-badge cut">${h.level}</div>
  <div class="col"><span class="lab">Level ${h.level}</span><span class="name">${h.levelName}</span></div>
  <div class="sep" style="margin:12px 2px"></div>
  <div class="col"><span class="lab">${h.goal}</span><span class="prog">${pips(h.done, h.of)}${h.done} / ${h.of}</span></div>
  <i data-i="chevd"></i>
</div>
<div class="isle clock">
  <div class="stat"><span class="lab">${h.day}</span><span class="v">${h.time}</span></div>
  <div class="sep" style="margin:12px 0"></div>
  <div class="ctl">
    <button class="ibtn ${h.paused ? 'on' : ''}"><i data-i="${h.paused ? 'play' : 'pause'}"></i></button>
    <div class="seg num">${speeds.map((s) => `<button class="${!h.paused && s === h.speed ? 'on' : ''}">${s}</button>`).join('')}</div>
  </div>
  <div class="sep"></div>
  <button class="ibtn"><i data-i="menu"></i></button>
</div>
<div class="isle views">
  <span class="lab">View</span>
  <div class="seg">${views
    .map(
      ([id, ic, l, k], i) =>
        `${i ? '<i data-i="chev" class="sepc"></i>' : ''}<button class="${id === h.view ? 'on' : ''}"><i data-i="${ic}"></i>${l}${k ? `<kbd class="s">${k}</kbd>` : ''}</button>`,
    )
    .join('')}</div>
</div>
<div class="isle dock">${dock
  .map(
    ([id, ic, l], i) =>
      `<button class="d ${id === h.dock ? 'on' : ''} ${id === h.hot ? 'hot' : ''}"><kbd class="s">${i + 1}</kbd><i data-i="${ic}"></i><span>${l}</span>${h.badges[id] ? `<b class="badge">${h.badges[id]}</b>` : ''}</button>`,
  )
  .join('')}</div>
<div class="isle lenses">
  <span class="lab">Overlay</span>
  ${lenses.map(([id, ic, l, k]) => `<button class="lens ${id === h.lens ? 'on' : ''}"><i data-i="${ic}"></i>${l}<kbd class="s">${k}</kbd></button>`).join('')}
</div>`;
document.querySelector('.stage').insertAdjacentHTML('beforeend', html);
