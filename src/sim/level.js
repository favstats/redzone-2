// The strip: zones joined by passages, assembled from reusable building blocks. Everything here
// is plain data (oriented boxes and circles), so the rules, the tests and the renderer share it.
export const H = 1040, ZONE_W = 1600, CELL = 40, ROWS = H / CELL, GATE = 220;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// What each place looks like is decided by the renderer; what lives there is decided here.
export const THEMES = {
  yard: { name: 'Sector 7', packs: ['zombie', 'zombie', 'charger', 'brute', 'spitter'], hazards: ['lava', 'ice', 'wind'] },
  rail: { name: 'Rail Yard', packs: ['warden', 'brute', 'charger', 'zombie', 'spitter'], hazards: ['lava', 'wind'] },
  ward: { name: 'Hospital', packs: ['bloater', 'zombie', 'howler', 'zombie', 'charger'], hazards: ['ice', 'lava'] },
  docks: { name: 'The Docks', packs: ['harrier', 'lancer', 'spitter', 'warden', 'zombie'], hazards: ['wind', 'ice'] },
  nest: { name: 'The Nest', packs: ['swarm', 'howler', 'bloater', 'harrier', 'lancer', 'brute'], hazards: ['lava'] },
};
export const PASSAGES = ['bridge', 'breach', 'chase', 'relays', 'ambush'];

const box = (kind, x, y, w, h, a = 0, o = {}) => ({ kind, x, y, w, h, a, ...o });
const post = (kind, x, y, r, o = {}) => ({ kind, x, y, r, a: 0, ...o });
const spin = (list, cx, cy, a, flip = 1) => list.map((q) => { const c = Math.cos(a), s = Math.sin(a), y = q.y * flip; return { ...q, x: cx + q.x * c - y * s, y: cy + q.x * s + y * c, a: (q.a * flip) + a }; });

// Each block returns walls around (0, 0) and fits inside roughly 340 x 220 px.
const BLOCKS = {
  stack: (R) => [box('container', -70, 0, 192, 78, R(-0.06, 0.06), { hue: R() }), box('container', 74, R(-30, 30), 192, 78, 1.57 + R(-0.12, 0.12), { hue: R(), top: 1 })],
  lane: (R) => [box('container', 0, -66, 192, 78, R(-0.05, 0.05), { hue: R(), top: 1 }), box('container', R(-20, 20), 74, 192, 78, R(-0.05, 0.05), { hue: R() })],
  wreck: (R) => [box('wreck', 0, 0, 250, 84, R(-0.5, 0.5), { hue: R() })],
  ridge: (R) => { const n = 4, out = [], b = R(-0.9, 0.9); for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5; out.push(post('rock', t * 250, b * (t * t - 0.12) * 150, R(30, 44), { seed: R() * 99 })); } return out; },
  bags: (R) => [box('bags', 0, 0, 150, 28, 0, { low: 1 }), box('bags', 92, 42, 90, 28, 1.25, { low: 1 }), box('bags', -92, 42, 90, 28, -1.25, { low: 1 })],
  pillars: (R) => [[-80, -55], [80, -55], [-80, 55], [80, 55]].map(([x, y]) => post('pillar', x + R(-8, 8), y + R(-8, 8), 17, { seed: R() * 99 })),
  silo: (R) => [post('silo', 0, 0, R(46, 58), { seed: R() * 99 }), box('bags', 96, 0, 70, 28, 1.57, { low: 1 })],
  pipes: (R) => [box('pipes', 0, 0, 280, 40, R(-0.2, 0.2), { low: 1 })],
  tents: (R) => [box('tent', -62, 0, 110, 150, R(-0.05, 0.05), { seed: R() * 99 }), box('tent', 72, R(-20, 20), 110, 150, R(-0.05, 0.05), { seed: R() * 99 })],
  ambulance: (R) => [box('ambulance', 0, 0, 170, 76, R(-0.7, 0.7))],
  crystal: (R) => { const out = []; for (let i = 0; i < 5; i++) { const a = i * 1.35 + R(-0.3, 0.3), d = i ? R(44, 82) : 0; out.push(post('crystal', Math.cos(a) * d * 1.3, Math.sin(a) * d, i ? R(18, 28) : R(34, 42), { seed: R() * 99 })); } return out; },
  root: (R) => { const out = []; for (let i = 0; i < 5; i++) out.push(post('root', (i - 2) * 58, Math.sin(i * 1.3 + R(-0.4, 0.4)) * 34, R(24, 34), { seed: R() * 99 })); return out; },
  boat: (R) => [box('boat', 0, 0, 270, 96, R(-0.35, 0.35))],
  crates: (R) => [box('crate', -40, 0, 62, 62, R(-0.4, 0.4), { hue: R() }), box('crate', 32, 22, 62, 62, R(-0.4, 0.4), { hue: R() }), box('crate', 12, -48, 50, 50, R(-0.4, 0.4), { hue: R(), low: 1 })],
};
const KITS = {
  yard: ['stack', 'lane', 'bags', 'wreck', 'crates', 'pillars', 'silo'],
  rail: ['crates', 'bags', 'pipes', 'stack', 'pillars', 'ridge'],
  ward: ['tents', 'ambulance', 'bags', 'pillars', 'tents', 'crates'],
  docks: ['boat', 'lane', 'pipes', 'crates', 'stack', 'bags'],
  nest: ['crystal', 'root', 'ridge', 'crystal', 'root', 'wreck'],
};

export function insideWall(w, x, y, pad = 0) {
  const dx = x - w.x, dy = y - w.y;
  if (w.r) return dx * dx + dy * dy < (w.r + pad) ** 2;
  const c = Math.cos(w.a), s = Math.sin(w.a);
  return Math.abs(dx * c + dy * s) < w.w / 2 + pad && Math.abs(-dx * s + dy * c) < w.h / 2 + pad;
}
// Where along a->b (0..1) the segment enters the wall, or -1.
export function segWall(w, ax, ay, bx, by, pad = 0) {
  if (w.r) {
    const dx = bx - ax, dy = by - ay, fx = ax - w.x, fy = ay - w.y, r = w.r + pad, A = dx * dx + dy * dy, B = fx * dx + fy * dy, C = fx * fx + fy * fy - r * r;
    if (C < 0) return 0; const D = B * B - A * C; if (D < 0 || A === 0) return -1; const t = (-B - Math.sqrt(D)) / A; return t >= 0 && t <= 1 ? t : -1;
  }
  const c = Math.cos(w.a), s = Math.sin(w.a), x = ax - w.x, y = ay - w.y, ex = bx - ax, ey = by - ay;
  const px = x * c + y * s, py = -x * s + y * c, dx = ex * c + ey * s, dy = -ex * s + ey * c, hw = w.w / 2 + pad, hh = w.h / 2 + pad;
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[px, dx, hw], [py, dy, hh]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return -1; continue; }
    let a = (-h - p) / d, b = (h - p) / d; if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return -1;
  }
  return t0;
}

export class Level {
  constructor(random, { plain = false } = {}) { this.random = random; this.plain = plain; this.sections = []; this.version = 0; this.bins = new Map(); this.small = []; this.big = []; this.last = []; this.addZone(); }
  R(a, b) { const r = this.random(); return a === undefined ? r : b === undefined ? r * a : a + r * (b - a); }
  pick(l) { return l[Math.floor(this.random() * l.length)]; }
  get end() { const s = this.sections[this.sections.length - 1]; return s ? s.x1 : 0; }
  at(x) { let s = this.sections[0]; for (const q of this.sections) if (x >= q.x0) s = q; return s; }
  // Always keep a couple of sections built beyond the player, so nothing ever loads on the way.
  ahead(i) { if (!this.plain) while (this.sections.length < i + 4) this.sections[this.sections.length - 1].type === 'zone' ? this.addPassage() : this.addZone(); }

  shell(o, w) {
    const x0 = this.end, prev = this.sections[this.sections.length - 1], i = this.sections.length;
    const s = { i, x0, x1: x0 + w, inY: prev ? prev.gateY : H / 2, gateY: this.plain || i === 0 ? H / 2 : this.pick([380, 520, 520, 660]), walls: [], barrels: [], gap: null, goal: null, open: 0, state: 'ahead', blocks: [], ...o };
    if (!prev) s.walls.push(box('edge', x0 - 30, H / 2, 60, H + 80));
    const top = s.gateY - GATE / 2, bot = s.gateY + GATE / 2;
    s.walls.push(box('edge', s.x1, (top - 40) / 2, 46, top + 40), box('edge', s.x1, (bot + H + 40) / 2, 46, H + 40 - bot));
    s.gate = box('gate', s.x1, s.gateY, 30, GATE + 8); s.walls.push(s.gate);
    return s;
  }

  // Try a block; keep it only if there is still a clear way through for something the size of a brute.
  tryBlock(s, name, cx, cy, a = 0, flip = 1) {
    const add = spin(BLOCKS[name]((x, y) => this.R(x, y)), cx, cy, a, flip);
    const bad = add.some((w) => { const e = w.r || Math.max(w.w, w.h) / 2; return w.x - e < s.x0 + 70 || w.x + e > s.x1 - 70 || w.y < 60 || w.y > H - 60; })
      || add.some((w) => s.walls.some((o) => o.kind !== 'edge' && Math.hypot(o.x - w.x, o.y - w.y) < (o.r || Math.max(o.w, o.h) / 2) + (w.r || Math.max(w.w, w.h) / 2) + 34))
      || (s.clear || []).some(([x, y, r]) => add.some((w) => insideWall(w, x, y, r)));
    if (bad) return false;
    s.walls.push(...add);
    if (!this.passable(s)) { s.walls.length -= add.length; return false; }
    s.blocks.push(name);
    return true;
  }
  passable(s) {
    const cols = Math.ceil((s.x1 - s.x0) / CELL), ok = (cx, cy) => { const x = s.x0 + (cx + 0.5) * CELL, y = (cy + 0.5) * CELL; return !s.walls.some((w) => w.kind !== 'gate' && w.kind !== 'deck' && insideWall(w, x, y, 30)); };
    const free = new Uint8Array(cols * ROWS); let total = 0; for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) if (ok(x, y)) { free[y * cols + x] = 1; total++; }
    const row = (y) => clamp(Math.floor(y / CELL), 0, ROWS - 1); let start = -1; for (let x = 0; x < 6 && start < 0; x++) if (free[row(s.inY) * cols + x]) start = row(s.inY) * cols + x;
    if (start < 0) return false;
    const seen = new Uint8Array(free.length), st = [start]; seen[start] = 1; let n = 0;
    while (st.length) { const k = st.pop(), x = k % cols, y = (k / cols) | 0; n++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, q = Y * cols + X; if (X < 0 || Y < 0 || X >= cols || Y >= ROWS || seen[q] || !free[q]) continue; seen[q] = 1; st.push(q); } }
    let out = false; for (let x = cols - 6; x < cols; x++) if (seen[row(s.gateY) * cols + x]) out = true;
    return out && n > total * 0.985;
  }
  chasm(s, x0, x1, decks) { // a break in the ground with one or more crossings
    s.gap = { x0, x1, decks }; let y = -40; const x = (x0 + x1) / 2, w = x1 - x0;
    for (const d of [...decks].sort((a, b) => a.y - b.y)) { const t = d.y - d.w / 2; s.walls.push(box('gap', x, (y + t) / 2, w, t - y, 0, { low: 2 })); if (!d.down) { d.wall = box('deck', x, d.y, w, d.w, 0, { low: 2 }); s.walls.push(d.wall); } y = d.y + d.w / 2; }
    s.walls.push(box('gap', x, (y + H + 40) / 2, w, H + 40 - y, 0, { low: 2 }));
  }
  barrels(s, n, kind = 'barrel') {
    for (let i = 0, k = 0; i < 40 && k < n; i++) {
      const x = this.R(s.x0 + 120, s.x1 - 120), y = this.R(70, H - 70); if ((s.clear || []).some(([a, b, r]) => Math.hypot(a - x, b - y) < r)) continue;
      const m = kind === 'egg' ? 3 : 1 + Math.floor(this.R(3)); for (let j = 0; j < m; j++) { const bx = x + (j ? this.R(-34, 34) : 0), by = y + (j ? this.R(-34, 34) : 0); if (!s.walls.some((w) => insideWall(w, bx, by, 20)) && !s.barrels.some((o) => Math.hypot(o.x - bx, o.y - by) < 25)) s.barrels.push({ kind, x: bx, y: by, r: kind === 'egg' ? 13 : 11, hp: kind === 'egg' ? 14 : 18, seed: this.R(99) }); } k++;
    }
  }

  addZone() {
    const n = this.sections.filter((s) => s.type === 'zone').length, last = this.sections.filter((s) => s.type === 'zone').slice(-2).map((s) => s.theme);
    const theme = n === 0 ? 'yard' : n === 1 ? this.pick(['rail', 'ward', 'docks']) : this.pick(Object.keys(THEMES).filter((t) => !last.includes(t) && !(t === 'nest' && n < 3)));
    const s = this.shell({ type: 'zone', zone: n, theme, quota: this.plain ? Infinity : n % 2 ? 3 : 2, cx: 0, cy: H / 2 }, ZONE_W);
    s.cx = s.x0 + ZONE_W / 2; s.clear = [[s.cx, s.cy, this.plain ? 900 : 215], [s.x0 + 90, s.inY, 105], [s.x1 - 90, s.gateY, 105]]; if (n === 0) s.clear.push([998, 405, 110]); // where the opening shot leaves the Captain
    if (!this.plain) {
      if (theme === 'docks') { const left = this.random() < 0.5, x = s.x0 + (left ? 420 : 1080), y = this.R(180, 300); this.chasm(s, x, x + 120, [{ y, w: 130, down: 1 }, { y: y + this.R(270, 330), w: 130, down: 1 }, { y: 900, w: 110, down: 1 }]); s.blocks.push('channel'); }
      if (theme === 'rail') { const y = this.pick([230, 810]), off = this.R(0, 60); s.rail = y; for (let k = 0; k < 4; k++) if (k !== 1 || this.random() < 0.4) this.tryPiece(s, box('wagon', s.x0 + 270 + off + k * 350, y, 264, 88, 0, { hue: this.R(), open: this.random() < 0.4 })); s.blocks.push('train'); }
      const slots = [[290, 235], [800, 185], [1310, 235], [290, 805], [800, 860], [1310, 805], [430, 520], [1180, 520]].sort(() => this.random() - 0.5);
      let left = 5 + Math.floor(this.R(2)); const kit = KITS[theme]; let k = Math.floor(this.R(kit.length));
      for (const [x, y] of slots) { if (left <= 0) break; for (let t = 0; t < 3; t++) if (this.tryBlock(s, kit[k++ % kit.length], s.x0 + x + this.R(-50, 50), y + this.R(-25, 25), this.pick([0, 0, 1.57, 3.14]) + this.R(-0.15, 0.15), this.random() < 0.5 ? 1 : -1)) { left--; break; } }
      this.barrels(s, theme === 'nest' ? 1 : 3); if (theme === 'nest') this.barrels(s, 4, 'egg');
    }
    return this.commit(s);
  }
  tryPiece(s, w) { s.walls.push(w); if (this.passable(s)) return true; s.walls.pop(); return false; }

  addPassage() {
    const kind = this.pick(PASSAGES.filter((k) => !this.last.includes(k))); this.last = [kind, ...this.last].slice(0, 3);
    const theme = this.sections[this.sections.length - 1].theme, w = { bridge: 1240, breach: 1080, chase: 2000, relays: 1280, ambush: 1120 }[kind];
    const s = this.shell({ type: 'pass', kind, theme }, w); s.clear = [[s.x0 + 90, s.inY, 105], [s.x1 - 90, s.gateY, 105]];
    if (kind === 'bridge') {
      const x = s.x0 + 640, y = this.pick([330, 520, 710]); this.chasm(s, x, x + 250, [{ y, w: 150, down: 0 }]); s.goal = { x: x - 190, y, r: 170, need: 22, ring: 1 }; s.clear.push([s.goal.x, y, 80], [x - 60, y, 80], [x + 310, y, 90]); this.unlock(s, false);
      for (const [a, b] of [[-420, -190], [-420, 190], [-130, -230], [-130, 230], [440, -180], [440, 200]]) this.tryBlock(s, this.pick(['bags', 'crates', 'ridge', 'bags']), x + a + this.R(-30, 30), clamp(y + b, 90, H - 90), this.R(0, 3), 1);
    } else if (kind === 'breach') {
      s.goal = { x: s.x1 - 130, y: s.gateY, r: 90, need: 20, plant: 1.2 }; s.clear.push([s.goal.x, s.goal.y, 110]); s.gate.kind = 'rockfall'; this.pinch(s, 2);
      this.tryBlock(s, 'bags', s.x1 - 420, s.gateY, 1.57, 1);
    } else if (kind === 'chase') { s.goal = { need: 1, chase: 1 }; this.unlock(s, false); this.pinch(s, 5); } else if (kind === 'relays') {
      s.goal = { x: s.x0 + 420, y: 260, r: 125, need: 9, ring: 1, next: [{ x: s.x0 + 880, y: 790 }] }; if (this.random() < 0.5) { s.goal.y = 790; s.goal.next[0].y = 260; }
      s.clear.push([s.goal.x, s.goal.y, 105], [s.goal.next[0].x, s.goal.next[0].y, 105]); for (let i = 0; i < 5; i++) this.tryBlock(s, this.pick(KITS[theme]), s.x0 + 180 + i * 230, i % 2 ? 330 + this.R(80) : 640 + this.R(80), this.R(0, 3), 1);
    } else { s.goal = { need: 1, ambush: 1 }; this.pinch(s, 1); for (let i = 0; i < 4; i++) this.tryBlock(s, this.pick(KITS[theme]), s.x0 + 260 + i * 210, i % 2 ? 260 : 780, this.R(0, 3), 1); }
    this.barrels(s, kind === 'chase' ? 3 : 2);
    return this.commit(s);
  }
  // Natural chokepoints: spurs of rock that reach in from both sides at different depths.
  pinch(s, n) {
    for (let i = 0; i < n; i++) {
      const x = s.x0 + ((i + 1) / (n + 1)) * (s.x1 - s.x0) + this.R(-40, 40), mid = clamp(this.R(300, 740), 260, 780), half = this.R(100, 150), add = [];
      for (const [from, to] of [[-20, mid - half], [H + 20, mid + half]]) { const L = Math.abs(to - from), m = Math.max(2, Math.round(L / 66)); for (let k = 0; k <= m; k++) add.push(post('rock', x + this.R(-16, 16), from + ((to - from) * k) / m, this.R(34, 44), { seed: this.R(99) })); }
      s.walls.push(...add); if (!this.passable(s)) s.walls.length -= add.length; else if (!s.blocks.includes('pinch')) s.blocks.push('pinch');
    }
  }

  commit(s) { delete s.clear; this.sections.push(s); this.rebuild(s); return s; }
  // Broad phase: walls by 200 px column, and per-column bit masks of blocked cells for pathfinding.
  rebuild(s) {
    this.version++; const a = Math.floor((s.x0 - 400) / 200), b = Math.floor((s.x1 + 400) / 200);
    for (let k = a; k <= b; k++) this.bins.set(k, []);
    for (const q of this.sections) for (const w of q.walls) { if (w.off) continue; const e = w.r || Math.hypot(w.w, w.h) / 2; for (let k = Math.floor((w.x - e) / 200); k <= Math.floor((w.x + e) / 200); k++) if (k >= a && k <= b) this.bins.get(k).push(w); }
    for (let c = Math.max(0, Math.floor(s.x0 / CELL) - 1); c <= Math.ceil(s.x1 / CELL); c++) { let m = 0, g = 0; const x = (c + 0.5) * CELL, near = this.near(x); for (let y = 0; y < ROWS; y++) { const Y = (y + 0.5) * CELL; if (near.some((w) => insideWall(w, x, Y, 15))) m |= 1 << y; if (near.some((w) => insideWall(w, x, Y, 30))) g |= 1 << y; } this.small[c] = m; this.big[c] = g; }
  }
  near(x) { return this.bins.get(Math.floor(x / 200)) || NONE; }
  unlock(s, rebuild = true) { s.open = 1; s.gate.off = true; if (rebuild) this.rebuild(s); }
  lower(s) { const d = s.gap.decks.find((q) => !q.down); if (d) { d.down = 1; d.wall.off = true; this.rebuild(s); } }

  free(x, y, pad = 20) { return y > pad && y < H - pad && x > 30 && !this.near(x).some((w) => insideWall(w, x, y, pad)); }
  // Slide a round body out of anything solid. `over` 2 = flies, 1 = shot over low cover.
  push(o, r = o.r) {
    let hit = null;
    for (const w of this.near(o.x)) {
      const dx = o.x - w.x, dy = o.y - w.y;
      if (w.r) { const m = w.r + r, d2 = dx * dx + dy * dy; if (d2 < m * m) { const d = Math.sqrt(d2) || 1; o.x = w.x + (dx / d) * m; o.y = w.y + (dy / d) * m; hit = w; } continue; }
      const c = Math.cos(w.a), s = Math.sin(w.a), lx = dx * c + dy * s, ly = -dx * s + dy * c, hw = w.w / 2, hh = w.h / 2;
      if (Math.abs(lx) > hw + r || Math.abs(ly) > hh + r) continue;
      const qx = clamp(lx, -hw, hw), qy = clamp(ly, -hh, hh); let ox = lx - qx, oy = ly - qy; const d = Math.hypot(ox, oy);
      if (d >= r) continue;
      let nx, ny; if (d > 0.001) { nx = qx + (ox / d) * r; ny = qy + (oy / d) * r; } else if (hw - Math.abs(lx) < hh - Math.abs(ly)) { nx = Math.sign(lx || 1) * (hw + r); ny = ly; } else { nx = lx; ny = Math.sign(ly || 1) * (hh + r); }
      o.x = w.x + nx * c - ny * s; o.y = w.y + nx * s + ny * c; hit = w;
    }
    return hit;
  }
  // First solid thing between two points. low: 0 sees over low cover, 1 is stopped by it.
  hit(ax, ay, bx, by, pad = 0, low = 0) {
    let best = -1, t = 2; const a = Math.floor(Math.min(ax, bx) / 200), b = Math.floor(Math.max(ax, bx) / 200);
    for (let k = a; k <= b; k++) for (const w of this.bins.get(k) || NONE) { if (w.low === 2 ? low < 2 : w.low && !low) continue; const q = segWall(w, ax, ay, bx, by, pad); if (q >= 0 && q < t) { t = q; best = w; } }
    return best === -1 ? null : { w: best, t };
  }
  walkable(ax, ay, bx, by, pad = 14) { return !this.hit(ax, ay, bx, by, pad, 2); }
}
const NONE = [];

// Shortest-way-to-here map over a window of the strip. One field serves every enemy with that goal.
export class Field {
  constructor(level, big = false, span = 1900) { this.level = level; this.big = big; this.cols = Math.ceil((span * 2) / CELL); this.span = span; this.d = new Uint16Array(this.cols * ROWS); this.key = ''; }
  aim(x, y) {
    const cx = Math.floor(x / CELL), cy = clamp(Math.floor(y / CELL), 0, ROWS - 1), key = `${cx},${cy},${this.level.version}`; if (key === this.key) return; this.key = key;
    const { d, cols } = this, mask = this.big ? this.level.big : this.level.small, c0 = (this.c0 = cx - (cols >> 1)); d.fill(65535);
    const B = [[], [], [], [], [], [], [], []]; let left = 1, cost = 0; const s = cy * cols + (cx - c0); d[s] = 0; B[0].push(s);
    while (left > 0) { const q = B[cost & 7]; while (q.length) { const k = q.pop(); left--; if (d[k] !== cost) continue; const X = k % cols, Y = (k / cols) | 0; for (let i = 0; i < 8; i++) { const nx = X + DX[i], ny = Y + DY[i]; if (nx < 0 || ny < 0 || nx >= cols || ny >= ROWS) continue; const m = mask[nx + c0]; if (m === undefined || (m >> ny) & 1) continue; if (i > 3 && (((mask[nx + c0] >> Y) & 1) || ((mask[X + c0] >> ny) & 1))) continue; const n = cost + (i > 3 ? 7 : 5), j = ny * cols + nx; if (n < d[j]) { d[j] = n; B[n & 7].push(j); left++; } } } cost++; if (cost > 60000) break; }
  }
  // Direction to walk from here, or null when the goal cannot be reached.
  dir(x, y) {
    if (!this.key) return null;
    const cx = Math.floor(x / CELL) - this.c0, cy = clamp(Math.floor(y / CELL), 0, ROWS - 1), { d, cols } = this; if (cx < 1 || cx >= cols - 1) return null;
    let b = d[cy * cols + cx], bx = 0, by = 0, any = false; for (let i = 0; i < 8; i++) { const nx = cx + DX[i], ny = cy + DY[i]; if (ny < 0 || ny >= ROWS) continue; const v = d[ny * cols + nx]; if (v >= b) continue; if (i > 3 && (d[cy * cols + nx] === 65535 || d[ny * cols + cx] === 65535)) continue; b = v; bx = nx; by = ny; any = true; }
    if (!any) return null; const tx = (bx + this.c0 + 0.5) * CELL - x, ty = (by + 0.5) * CELL - y, l = Math.hypot(tx, ty) || 1; return [tx / l, ty / l];
  }
  reach(x, y) { if (!this.key) return false; const cx = Math.floor(x / CELL) - this.c0, cy = clamp(Math.floor(y / CELL), 0, ROWS - 1); return cx >= 0 && cx < this.cols && this.d[cy * this.cols + cx] < 65535; }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
