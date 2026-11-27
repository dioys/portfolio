// Light/dark switch. Runs in <head> so a saved theme applies before the page shows (no flash).
const root = document.documentElement;
root.dataset.theme = localStorage.theme || '';
const setTheme = t => localStorage.theme = root.dataset.theme = t;

// Puzzle flip: each piece turns over (front = old page, back = new page), from the button diagonally to the far corner.
const S = 32, R = 6;                   // piece size and knob size (px)
const STEP = 32, FLIP = 150, P = 140;      // ms between diagonal steps, ms for one piece to turn over, 3D camera distance

// Outline of one puzzle piece around its centre: knobs out on the right and bottom, holes on the left and top.
const outline = (() => {
  const pts = [[0, 0]], arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 4; i++) { const t = a0 + (a1 - a0) * i / 4; pts.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); } };
  arc(S / 2, 0, Math.PI, 0); pts.push([S, 0]); arc(S, S / 2, -Math.PI / 2, Math.PI / 2); pts.push([S, S]);
  arc(S / 2, S, 0, Math.PI); pts.push([0, S]); arc(0, S / 2, Math.PI / 2, -Math.PI / 2);
  return pts.map(([u, v]) => [u - S / 2, v - S / 2]);
})();

// One piece centred at (cx, cy), turned by angle a around its vertical middle, with 3D perspective.
const piece = (cx, cy, a) => {
  const cos = Math.cos(a), sin = Math.sin(a);
  return 'M' + outline.map(([u, v]) => { const f = P / (P + u * sin); return `${(cx + u * cos * f).toFixed(1)} ${(cy + v * f).toFixed(1)}`; }).join('L') + 'Z';
};

// The real page switches to the new theme at once. Over it sits a live copy of the page in the old theme,
// cut into puzzle pieces that flip away, so both sides keep moving. A black layer is the gap behind a turning piece.
function puzzle(btn, next) {
  const b = btn.getBoundingClientRect(), bc = Math.floor((b.left + b.width / 2) / S), br = Math.floor((b.top + b.height / 2) / S);
  const cols = Math.floor(innerWidth / S), rows = Math.floor(innerHeight / S), cells = [];
  for (let r = -1; r <= rows; r++) for (let c = -1; c <= cols; c++) cells.push([c * S + S / 2, r * S + S / 2, Math.abs(c - bc) + Math.abs(r - br)]);
  const rect = (c0, c1, y) => (c0 = Math.max(c0, -1), c1 = Math.min(c1, cols), c0 > c1 ? '' : `M${c0 * S} ${y}H${(c1 + 1) * S}V${y + S}H${c0 * S}Z`);
  const total = Math.max(...cells.map(p => p[2])) * STEP + FLIP;

  // Live copy of the page in the old theme
  const now = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const old = document.createElement('div'), page = document.createElement('div'), gap = document.createElement('div');
  old.className = 'flip-old'; page.className = 'flip-page'; gap.className = 'flip-gap';
  old.dataset.theme = now; old.inert = gap.inert = true;
  old.style.width = page.style.width = document.documentElement.clientWidth + 'px';
  for (const el of [...document.body.children]) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'DIALOG') continue;
    const copy = el.cloneNode(true);
    if (el.id === 'circuit') { copy.getContext('2d').drawImage(el, 0, 0); old.append(copy); }   // keep the old circuit picture
    else page.append(copy);
  }
  const nav = document.querySelector('.nav');
  if (nav) { const top = nav.cloneNode(true); top.classList.add('flip-nav'); old.append(top); }   // the top bar stays at the top
  old.prepend(page);
  document.body.append(gap, old);
  const pairs = (sel) => [...document.querySelectorAll(sel)].filter(e => !old.contains(e)).map((e, k) => [e, page.querySelectorAll(sel)[k]]);
  for (const [real, copy] of pairs('.logos')) {                // logo strip: same position as the real one
    const ra = real.getAnimations()[0], ca = copy?.getAnimations()[0];
    if (ra && ca) ca.currentTime = ra.currentTime;
  }
  const tracks = pairs('.track');
  setTheme(next);

  const t0 = performance.now();
  const draw = () => {
    const t = performance.now() - t0;
    page.style.transform = `translateY(${-scrollY}px)`;
    for (const [real, copy] of tracks) if (copy) copy.style.transform = real.style.transform;   // projects slider: follow the real one
    const D = Math.floor((t - FLIP) / STEP), U = Math.floor(t / STEP) + 1;   // last finished step, first untouched step
    let o = '', g = '';
    for (let r = -1; r <= rows; r++) {    // untouched area: a few plain rectangles per row (fast)
      const u = U + 1 - Math.abs(r - br);
      o += u <= 0 ? rect(-1, cols, r * S) : rect(-1, bc - u, r * S) + rect(bc + u, cols, r * S);
    }
    for (const [x, y, d] of cells) {
      if (d < D - 1 || d > U + 1) continue;
      const a = Math.min(1, Math.max(0, (t - d * STEP) / FLIP)) * Math.PI;
      if (d > D && d < U) g += `M${x - S / 2} ${y - S / 2}h${S}v${S}h${-S}Z`;          // black gap under a turning piece
      if (a < Math.PI / 2) o += piece(x, y, a);                                         // front: old page
      else if (d > D) g += piece(x, y, a - Math.PI);                                    // back: a hole showing the new page
    }
    old.style.clipPath = `path("${o || 'M0 0Z'}")`;
    gap.style.clipPath = `path(evenodd, "${g || 'M0 0Z'}")`;
    if (t < total) requestAnimationFrame(draw); else { old.remove(); gap.remove(); }
  };
  draw();
}

addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('theme');
  btn.onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    if (document.querySelector('.flip-old')) return;                                  // ignore clicks during a flip
    matchMedia('(prefers-reduced-motion: reduce)').matches ? setTheme(next) : puzzle(btn, next);   // reduce motion: switch instantly
  };
});
