// Circuit-board background: one connected network of faint traces, dark until you click.
// Click anywhere: light runs out from the nearest junction along the traces, splitting at every branch.
(() => {
  const cv = document.getElementById('circuit'), ctx = cv.getContext('2d'), board = document.createElement('canvas');
  const G = 24, SPEED = .45, TAIL = 120, REACH = 520;   // grid px, light speed px/ms, glow length px, how far one click reaches px
  const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];   // in turning order
  const rand = (a, b) => a + Math.random() * (b - a);
  let W, H, cols, rows, pts, edges, len, adj, waves = [], boardKey = '', last = 0;

  // Grow one tree of traces from the centre: every new trace starts on an existing one, so it is all connected.
  // It grows toward random empty spots so it fills the whole screen evenly.
  function build() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; boardKey = '';
    for (const c of [cv, board]) { c.width = W * dpr; c.height = H * dpr; c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); }
    cols = Math.ceil(W / G) + 1; rows = Math.ceil(H / G) + 1;
    const id = (x, y) => y * cols + x, key = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
    const used = new Uint8Array(cols * rows), diag = new Set(), net = [id(cols >> 1, rows >> 1)];
    pts = Array.from({ length: cols * rows }, (_, n) => [(n % cols) * G, ((n / cols) | 0) * G]);
    adj = pts.map(() => []); edges = []; len = []; used[net[0]] = 1;
    for (let i = 0; i < cols * rows * 8 && net.length < cols * rows * .45; i++) {
      // Pick a random empty spot, find the closest point already on the network, and grow a trace toward it.
      const tx = Math.floor(rand(0, cols)), ty = Math.floor(rand(0, rows));
      if (used[id(tx, ty)]) continue;
      let n = -1;
      for (let r = 1; r <= 6 && n < 0; r++) for (let y = ty - r; y <= ty + r && n < 0; y++) for (let x = tx - r; x <= tx + r; x++)
        if (x >= 0 && y >= 0 && x < cols && y < rows && used[id(x, y)]) { n = id(x, y); break; }
      if (n < 0) continue;                                                                // too far from the network for now
      let x = n % cols, y = (n / cols) | 0, ddx = tx - x, ddy = ty - y;
      if (Math.abs(ddx) > 2 * Math.abs(ddy)) ddy = 0; else if (Math.abs(ddy) > 2 * Math.abs(ddx)) ddx = 0;   // mostly straight lines
      let k = DIRS.findIndex(([a, b]) => a === Math.sign(ddx) && b === Math.sign(ddy));
      for (let s = Math.floor(rand(2, 10)); s > 0; s--) {
        if (Math.random() < .2) k = (k + (Math.random() < .5 ? 1 : 7)) % 8;               // sometimes turn 45 degrees
        const [dx, dy] = DIRS[k], nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || used[id(nx, ny)]) break;
        if (dx && dy && diag.has(key(id(nx, y), id(x, ny)))) break;                      // never cross another diagonal
        const m = id(nx, ny);
        if (dx && dy) diag.add(key(n, m));
        used[m] = 1; net.push(m);
        adj[n].push(edges.length); adj[m].push(edges.length); edges.push([n, m]); len.push(dx && dy ? G * Math.SQRT2 : G);
        n = m; x = nx; y = ny;
      }
    }
  }

  // The still board (traces, pads at the ends, dots at the splits), redrawn only when the size or theme colour changes.
  function drawBoard(color) {
    const b = board.getContext('2d');
    b.clearRect(0, 0, W, H);
    b.strokeStyle = b.fillStyle = color; b.lineWidth = 1;
    b.beginPath();
    for (const [a, c] of edges) { b.moveTo(...pts[a]); b.lineTo(...pts[c]); }
    b.stroke();
    adj.forEach((e, n) => {
      if (e.length === 1) { b.beginPath(); b.arc(...pts[n], 2.5, 0, 7); b.stroke(); }
      else if (e.length > 2) { b.beginPath(); b.arc(...pts[n], 1.8, 0, 7); b.fill(); }
    });
  }

  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    const cs = getComputedStyle(cv), line = cs.outlineColor, glow = cs.color;
    const redraw = boardKey !== line || waves.length;
    if (boardKey !== line) { drawBoard(line); boardKey = line; }
    if (redraw) {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(board, 0, 0, W, H);
      ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = glow; ctx.shadowBlur = 10; ctx.lineCap = 'round'; ctx.lineWidth = 2;
      waves = waves.filter(w => {
        const r = (w.t += dt) * SPEED;
        edges.forEach(([a, b], i) => {                 // light the part of each trace the wave is passing right now
          let [n, m] = w.d[a] <= w.d[b] ? [a, b] : [b, a];
          const dn = w.d[n]; if (dn === Infinity) return;
          const s0 = Math.max(dn, r - TAIL), s1 = Math.min(dn + len[i], r);
          if (s0 >= s1) return;
          const mid = (s0 + s1) / 2, alpha = (1 - (r - mid) / TAIL) * (1 - mid / REACH);
          if (alpha <= 0) return;
          const P = s => { const f = (s - dn) / len[i]; return [pts[n][0] + (pts[m][0] - pts[n][0]) * f, pts[n][1] + (pts[m][1] - pts[n][1]) * f]; };
          ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(...P(s0)); ctx.lineTo(...P(s1)); ctx.stroke();
        });
        w.ends.forEach(n => {                          // pads light up when the light reaches them, then fade
          const age = r - w.d[n];
          if (age < 0 || age > SPEED * 600) return;
          ctx.globalAlpha = (1 - age / (SPEED * 600)) * (1 - w.d[n] / REACH);
          ctx.beginPath(); ctx.arc(...pts[n], 3, 0, 7); ctx.fill();
        });
        return r < REACH + SPEED * 600;
      });
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    requestAnimationFrame(frame);
  }

  // Click: start at the nearest point of the network and measure how far every point is along the traces.
  addEventListener('pointerdown', e => {
    let start = -1, best = 3 * G;
    const cx = Math.round(e.clientX / G), cy = Math.round(e.clientY / G);
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) {
      const n = y * cols + x;
      if (x < 0 || y < 0 || x >= cols || y >= rows || !adj[n].length) continue;
      const d = Math.hypot(pts[n][0] - e.clientX, pts[n][1] - e.clientY);
      if (d < best) { best = d; start = n; }
    }
    if (start < 0) return;
    const d = new Float32Array(pts.length).fill(Infinity), todo = [start], ends = [];
    d[start] = 0;
    while (todo.length) {
      const n = todo.pop();
      if (adj[n].length === 1) ends.push(n);
      for (const i of adj[n]) {
        const m = edges[i][0] === n ? edges[i][1] : edges[i][0];
        if (d[m] === Infinity && d[n] < REACH) { d[m] = d[n] + len[i]; todo.push(m); }
      }
    }
    waves.push({ d, ends, t: 0 });
  });

  let lastW = 0;
  addEventListener('resize', () => { if (innerWidth !== lastW || Math.abs(innerHeight - H) > 150) { lastW = innerWidth; build(); } });
  lastW = innerWidth; build();
  requestAnimationFrame(frame);
})();
