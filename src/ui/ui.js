// Menus and heads-up display. Plain DOM; every write is cached so an idle HUD costs nothing.
import './style.css';
import { TURRETS, SKILLS, ACHIEVEMENTS, STORY, DIRECTIONS, BOSSES } from '../sim/data.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEYS = [['W A S D', 'Move'], ['Mouse', 'Aim'], ['C', 'Look through the Captain\'s eyes, and back'], ['Left click', 'Fire, hold for automatic'], ['R', 'Reload'], ['Shift', 'Sprint'], ['Space', 'Dash, with a moment of cover'], ['1 to 8, wheel', 'Switch weapon'], ['T', 'Place turret'], ['Tab', 'Change turret type'], ['B', 'Place barricade'], ['V', 'Plant vines'], ['M', 'Lay mine'], ['H', 'Healing platform for companions'], ['Q', 'Special ability'], ['K', 'Skill tree'], ['F', 'Damage numbers on or off'], ['Esc', 'Pause']];
const GFX = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];

export class UI {
  constructor(root, game, view, settings, act) {
    Object.assign(this, { root, game, view, settings, act }); this.c = new Map(); this.stack = []; this.says = []; this.icons = view.icons(); this.night = false;
    root.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="worn" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".03 .07" numOctaves="5" seed="7" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -13 9.1" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></svg>`);
    this.buildHud(); this.menus = el('div'); root.append(this.menus);
  }
  set(k, v, fn) { if (this.c.get(k) !== v) { this.c.set(k, v); fn(v); } }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const h = (this.hud = el('div', 'hud hide')), q = (s) => h.querySelector(s), ico = (n) => `<div class="ico" style="--i:url(${this.icons[n]})"></div>`;
    h.innerHTML = `
      <div class="tl"><div class="wave"><span class="num"></span><small></small></div><div class="phase"></div><div class="line"><i></i></div><div class="score num"></div></div>
      <canvas class="map" width="560" height="64" aria-hidden="true"></canvas><div class="fps num hide"></div>
      <div class="boss"></div><div class="feed" aria-live="polite"></div>
      <div class="combo" style="opacity:0"><b class="num"></b><small>kill streak</small></div>
      <div class="bl"><div class="note" aria-live="polite"></div><div class="hp"><b class="num"></b><small></small></div><div class="bar"><i class="lag"></i><i></i></div><div class="stam"><i></i></div></div>
      <div class="guns">${this.game.weapons.map((w, i) => `<div class="gun"><em>${i + 1}</em>${ico('gun' + i)}<s class="num"></s><div class="nm">${w.short || w.name}</div><div class="am num"></div><u style="transform:scaleX(0)"></u></div>`).join('')}</div>
      <div class="kit"><div class="tt"></div>
        <div class="it" data-k="turrets"><em>T</em>${ico('turret0')}<b class="num"></b></div><div class="it" data-k="barricades"><em>B</em>${ico('barricade')}<b class="num"></b></div><div class="it" data-k="vines"><em>V</em>${ico('vines')}<b class="num"></b></div>
        <div class="it" data-k="mines"><em>M</em>${ico('mine')}<b class="num"></b></div><div class="it" data-k="platformCD"><em>H</em>${ico('platform')}<i></i><p class="num"></p></div><div class="it word" data-k="specialCD"><em>Q</em><i></i><p class="num"></p></div></div>
      <div class="bars"><div class="name"></div></div>
      <svg class="cross" viewBox="-22 -22 44 44"><g fill="none" stroke="#efe6cf" stroke-width="2"><path class="arms"/><circle class="ring" r="17" stroke="#e2a24a" stroke-width="3" pathLength="1" stroke-dasharray="0 1" transform="rotate(-90)"/></g><circle r="1.4" fill="#efe6cf"/></svg>`;
    this.root.append(h);
    this.e = { wave: q('.wave span'), dir: q('.wave small'), phase: q('.phase'), line: q('.tl .line'), lineI: q('.tl .line i'), score: q('.score'), map: q('.map').getContext('2d'), fps: q('.fps'), boss: q('.boss'), feed: q('.feed'), combo: q('.combo'), comboB: q('.combo b'), bl: q('.bl'), note: q('.note'), hp: q('.hp b'), hpS: q('.hp small'), hpI: q('.bar i:not(.lag)'), hpL: q('.bar .lag'), stam: q('.stam i'), guns: [...h.querySelectorAll('.gun')], tt: q('.tt'), its: [...h.querySelectorAll('.it')], cross: q('.cross'), arms: q('.arms'), ring: q('.ring') };
    this.e.name = q('.name'); this.sayPool = Array.from({ length: 8 }, () => { const s = el('div', 'say hide', '<span></span>'); h.prepend(s); return { el: s, sp: s.firstChild, t: 0 }; });
    this.arrows = Array.from({ length: 7 }, () => { const a = el('div', 'arrow hide'); h.append(a); return a; });
  }

  update(dt, mouse, fps) {
    const g = this.game, p = g.player, e = this.e, S = (k, v, f) => this.set(k, v, f), sx = (n) => `scaleX(${Math.max(0, Math.min(1, n)).toFixed(3)})`;
    S('w', g.wave, (v) => { e.wave.textContent = `Wave ${v}`; }); const fight = g.fight && Math.abs(p.x - g.fight.cx) < 900, prep = g.waveTime <= g.prep, left = Math.max(0, Math.ceil(prep ? g.prep - g.waveTime : g.waveEnd - g.waveTime)), [task, part] = fight ? [prep ? `They drop in from the ${DIRECTIONS[g.waveDirection].toLowerCase()} in ${left}s` : left ? `Hold for ${left}s` : 'Finish it', prep ? g.waveTime / g.prep : (g.waveTime - g.prep) / (g.waveEnd - g.prep)] : this.errand(g);
    S('ph', `${fight}|${prep}|${task}`, () => { e.phase.textContent = task; e.phase.classList.toggle('warn', !!fight && prep && left <= 5); e.line.classList.toggle('hot', !!fight && !prep); });
    S('ln', sx(part), (v) => { e.lineI.style.transform = v; });
    S('sc', `${g.score}|${g.kills}`, () => { e.score.innerHTML = `${fmt(g.score)}<small>${fmt(g.kills)} kills</small>`; });
    S('hp', Math.ceil(p.hp), (v) => { e.hp.textContent = v; }); S('hm', p.hpMax, (v) => { e.hpS.textContent = `of ${v} health`; }); S('hb', sx(p.hp / p.hpMax), (v) => { e.hpI.style.transform = e.hpL.style.transform = v; }); S('lo', p.hp < p.hpMax * 0.3, (v) => e.bl.classList.toggle('low', v)); S('st', sx(p.stam / p.stamMax), (v) => { e.stam.style.transform = v; }); S('sf', p.stam >= p.stamMax - 0.5, (v) => e.stam.parentNode.classList.toggle('full', v)); S('ft', !!fight && !prep, (v) => this.hud.classList.toggle('fight', v));
    g.weapons.forEach((w, i) => { const n = e.guns[i], on = i === p.weapon; S('g' + i, `${on}|${w.unlocked}|${w.mag}|${w.reserve}`, () => { n.classList.toggle('on', on); n.classList.toggle('none', !w.unlocked); n.classList.toggle('dry', w.mag === 0); n.querySelector('s').textContent = w.unlocked ? w.mag + w.reserve : ''; n.querySelector('.am').innerHTML = `${w.mag}<small>${w.reserve}</small>`; }); if (on) S('rl' + i, p.reloadT > 0 ? sx(1 - p.reloadT / p.reloadDur) : 'scaleX(0)', (v) => { n.querySelector('u').style.transform = v; }); });
    const T = TURRETS[p.turretType]; S('tt', p.turretType, (v) => { e.tt.classList.add('lit'); clearTimeout(this.ttT); this.ttT = setTimeout(() => e.tt.classList.remove('lit'), 2600); e.tt.innerHTML = `<b>${T.name} turret</b>, costs ${T.cost}`; e.its[0].querySelector('.ico').style.setProperty('--i', `url(${this.icons['turret' + v]})`); });
    e.its.forEach((n) => { const k = n.dataset.k; if (k.endsWith('CD')) { const max = k === 'platformCD' ? 30 : 15, v = p[k]; S(k, Math.ceil(v), (c) => { n.querySelector('p').textContent = c > 0 ? c : k === 'specialCD' ? 'Special' : ''; n.classList.toggle('ready', c <= 0); }); S(k + 'b', (v / max).toFixed(2), (f) => { n.querySelector('i').style.transform = `scaleY(${f})`; }); } else S(k, p[k], (v) => { n.querySelector('b').textContent = v; n.classList.toggle('zero', k === 'turrets' ? v < T.cost : v <= 0); }); if (k === 'turrets') S('tz', p.turrets < T.cost, (z) => n.classList.toggle('zero', z)); });
    const cb = Math.floor(g.combo); S('cb', cb, (v) => { e.combo.style.opacity = v >= 3 ? 1 : 0; e.comboB.textContent = v; if (v > (this.lastC || 0) && v >= 3) { e.combo.classList.remove('bump'); void e.combo.offsetWidth; e.combo.classList.add('bump'); } this.lastC = v; });
    const bosses = g.enemies.filter((b) => b.bossType); S('bs', bosses.map((b) => b.id).join(), () => { e.boss.innerHTML = bosses.map((b) => `<section><div>${BOSSES[b.bossType].name}<small></small></div><div class="bar"><i></i></div></section>`).join(''); }); bosses.forEach((b, i) => { const s = e.boss.children[i]; if (!s) return; S('bh' + i, sx(b.hp / b.hpMax), (v) => { s.querySelector('i').style.transform = v; }); S('bn' + i, Math.ceil(b.hp), (v) => { s.querySelector('small').textContent = fmt(v); }); });
    S('fp', this.settings.showFps ? Math.round(fps) : -1, (v) => { e.fps.classList.toggle('hide', v < 0); e.fps.textContent = `${v} fps`; });
    this.crosshair(mouse, p, g); this.drawSays(dt); this.drawArrows(); this.mapT = (this.mapT || 0) + dt; if (this.mapT > 0.06) { this.mapT = 0; this.drawMap(); }
  }
  crosshair(m, p, g) {
    const e = this.e, w = g.weapon, gap = Math.round(5 + w.spread * 45 + p.recoil * 5); e.cross.style.transform = `translate(${m.x}px, ${m.y}px)`;
    this.set('xg', gap, (v) => { const a = v, b = v + 7; e.arms.setAttribute('d', `M0 ${-a}V${-b}M0 ${a}V${b}M${-a} 0H${-b}M${a} 0H${b}`); }); this.set('xr', p.reloadT > 0 ? (1 - p.reloadT / p.reloadDur).toFixed(2) : '0', (v) => e.ring.setAttribute('stroke-dasharray', `${v} 1`));
  }
  drawArrows() {
    const V = this.view, W = V.gfx.w, H = V.gfx.h, off = []; for (const e of this.game.enemies) { const q = V.project(e.x, e.y, 1); if (q.on) continue; const d = Math.hypot(e.x - this.game.player.x, e.y - this.game.player.y); if (d > 1100) continue; const dx = q.back ? W / 2 - q.x : q.x - W / 2, dy = this.view.first ? Math.abs(q.y - H / 2) * (q.back ? 1 : 0.2) : q.y - H / 2; off.push({ a: Math.atan2(dy, dx), d, b: e.bossType }); }
    off.sort((a, b) => (b.b ? 1 : 0) - (a.b ? 1 : 0) || a.d - b.d); const used = []; let n = 0; for (const o of off) { if (n >= this.arrows.length) break; if (used.some((u) => Math.abs(Math.atan2(Math.sin(u - o.a), Math.cos(u - o.a))) < 0.16)) continue; used.push(o.a); const A = this.arrows[n++], c = Math.cos(o.a), s = Math.sin(o.a), k = Math.min((W / 2 - 34) / Math.abs(c || 1e-6), (H / 2 - 34) / Math.abs(s || 1e-6)); A.className = o.b ? 'arrow boss-a' : 'arrow'; A.style.transform = `translate(${W / 2 + c * k}px, ${H / 2 + s * k}px) rotate(${o.a}rad)`; A.style.opacity = Math.max(0.35, 1 - o.d / 1300); } for (; n < this.arrows.length; n++) this.arrows[n].className = 'arrow hide';
  }
  // What to do when no wave is running, in as few words as it takes. The ground shows the rest.
  errand(g) {
    const s = g.sec, q = s.goal; if (s.type === 'zone') return s.state === 'lost' ? ['Take it back', s.retake || 0] : s.state === 'raid' ? ['Defend the beacon', 0] : ['The way on is open', 1];
    if (s.state === 'done') return ['The way on is open', 1]; if (q.chase) return ['Run', q.p || 0]; if (q.ambush) return [q.started ? 'Break the ambush' : 'Move up', q.p || 0]; if (q.plant) return [q.armed ? 'Hold until it blows' : 'Set the charge at the rocks', q.p || 0]; return [s.kind === 'bridge' ? 'Hold the ring until the bridge is down' : 'Hold the ring to start the relay', q.p || 0];
  }
  // The strip as one line: where you are stands wide open, everything else is folded up beside it.
  drawMap() {
    const c = this.e.map, g = this.game, L = g.level.sections, W = 560, Y = 36, i0 = Math.max(0, g.sec.i - 5), i1 = Math.min(L.length - 1, g.sec.i + 2), wt = (i) => (i === g.sec.i ? 7 : 1); let sum = 0; for (let i = i0; i <= i1; i++) sum += wt(i); c.clearRect(0, 0, W, 64);
    const at = {}; let x = 6; for (let i = i0; i <= i1; i++) { const w = ((W - 12) * wt(i)) / sum; at[i] = [x, w]; x += w; } const px = (wx) => { for (let i = i0; i <= i1; i++) { const s = L[i]; if (wx >= s.x0 && wx <= s.x1) return at[i][0] + ((wx - s.x0) / (s.x1 - s.x0)) * at[i][1]; } return wx < L[i0].x0 ? 3 : W - 3; };
    const blink = 0.5 + 0.5 * Math.sin(performance.now() / 170), bar = (a, b, y, h, col, al = 1) => { c.globalAlpha = al; c.fillStyle = col; c.fillRect(a, y, b - a, h); c.globalAlpha = 1; };
    for (let i = i0; i <= i1; i++) { const s = L[i], [a, w] = at[i], on = i === g.sec.i, mine = s.state === 'held' || s.state === 'done', bad = s.state === 'raid' || s.state === 'lost'; bar(a + 2, a + w - 2, Y - (on ? 1 : 2), on ? 2 : 4, bad ? '#e2502f' : mine ? '#58d8c6' : '#d8ccb0', bad ? 0.4 + 0.6 * blink : i > g.sec.i ? 0.25 : mine ? 0.75 : 0.6); if (s.type === 'zone' && !on) { c.globalAlpha = i > g.sec.i ? 0.35 : 1; c.fillStyle = bad ? '#e2502f' : mine ? '#58d8c6' : '#d8ccb0'; c.fillRect(a + w / 2 - 5, Y - 5, 10, 10); c.globalAlpha = 1; } }
    for (const d of g.drops) bar(px(d.x) - 2, px(d.x) + 2, 8, 12, d.side === 'foe' ? '#ff8a5a' : '#8af0e0', 0.4 + 0.6 * blink); for (const e of g.enemies) { const q = px(e.x), b = e.bossType ? 6 : 2; bar(q - b, q + b, Y - (e.bossType ? 20 : 11), e.bossType ? 18 : 9, '#e2502f', 0.8); }
    for (const t of [...g.turrets, ...g.allies]) { const q = px(t.x); bar(q - 2, q + 2, Y + 4, 6, '#58d8c6', 0.8); } for (const b of g.beacons) { const q = px(b.x); bar(q - 3, q + 3, Y - 7, 14, '#58d8c6'); }
    if (g.zoneWall && !g.zoneWall.stop) bar(6, Math.max(6, px(g.zoneWall.x)), Y - 5, 10, '#e2502f', 0.5); const q = px(g.player.x); c.fillStyle = '#fff6dc'; c.beginPath(); c.moveTo(q, Y + 3); c.lineTo(q - 8, Y + 17); c.lineTo(q + 8, Y + 17); c.fill();
  }
  // Bosses and last words always get through. Everyone else waits for a quiet moment.
  say(o) {
    const g = this.game, rank = o.color === '#ff5a48' ? 3 : o.life >= 3 || o.scale > 1.1 ? 2 : 1, up = this.sayPool.filter((q) => q.on && q.owner !== o.owner).length, now = performance.now(); if ((rank === 1 && (up || now < (this.hush || 0))) || (rank === 2 && up > 1)) return; if (rank < 3) { const q = this.view.project(o.owner.x, o.owner.y, 2.9), v = this.view.gfx; if (q.x < 0 || q.y < 0 || q.x > v.w || q.y > v.h) return; } if (rank < 3) this.hush = now + (this.hud.classList.contains('fight') ? 6000 : 3000);
    const near = Math.hypot(o.owner.x - g.player.x, o.owner.y - g.player.y); let s = this.sayPool.find((q) => q.t > 0 && q.owner === o.owner) || this.sayPool.find((q) => q.t <= 0); if (!s) { if (near > 500) return; s = this.sayPool.reduce((a, b) => (a.t < b.t ? a : b)); }
    s.owner = o.owner; s.t = o.life; s.sp.textContent = o.text; s.el.style.color = o.color || ''; s.el.style.fontSize = `${15 * (o.scale || 1)}px`; s.el.classList.remove('hide'); s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.on = true;
  }
  drawSays(dt) {
    const rows = []; for (const s of this.sayPool) { if (!s.on) continue; s.t -= dt; const o = s.owner; if (s.t <= 0 || !o) { s.on = false; s.el.classList.add('hide'); continue; } const q = this.view.project(o.x, o.y, o.bossType ? 6 : o.isPlayer ? 3 : 2.9); s.el.style.visibility = q.x < -60 || q.y < -20 || q.x > this.view.gfx.w + 60 || q.y > this.view.gfx.h + 80 ? 'hidden' : ''; let x = Math.max(8, Math.min(this.view.gfx.w - s.w - 8, q.x - s.w / 2)), y = q.y - s.h; for (let n = 0; n < rows.length; n++) { const r = rows.find((r) => x < r.x + r.w + 4 && r.x < x + s.w + 4 && y < r.y + r.h + 3 && r.y < y + s.h + 3); if (!r) break; y = r.y - s.h - 4; } rows.push({ x, y, w: s.w, h: s.h }); s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; s.el.style.opacity = Math.min(1, s.t * 4); }
  }
  msg(text, cat = 'info') {
    if (cat === 'weather' || cat === 'info' || cat === 'build' || cat === 'heal' || cat === 'warn' || cat === 'ally' || cat === 'special' || cat === 'power' || cat === 'ammo') return; // you can see it happen
    if (cat === 'ach' || cat === 'death') { const q = this.e.note; q.textContent = text; q.classList.add('lit'); clearTimeout(this.noteT); this.noteT = setTimeout(() => q.classList.remove('lit'), 4200); return; } // worth knowing, not worth covering the fight
    if (cat === 'boss' && this.settings.cinematic && this.view.dir.kind === 'boss') return; // the entrance already says it
    const f = this.e.feed, n = el('p', { wave: 'wave-m', boss: 'boss-m', warn: 'warn-m', denied: 'denied-m', zone: 'zone-m', raid: 'warn-m' }[cat] || ''); if (cat === 'denied') f.querySelectorAll('.denied-m').forEach((x) => x.remove());
    n.textContent = cat === 'boss' ? text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace('Appears!', 'appears') : text; const t = cat === 'wave' || cat === 'boss' ? 3 : cat === 'denied' ? 1.4 : 2.6; n.style.setProperty('--t', t + 's'); f.append(n); setTimeout(() => n.remove(), t * 1000); while (f.children.length > 3) f.firstChild.remove();
  }
  // While the camera has the floor the instruments step back; a boss gets its name on screen.
  film(cut) {
    const k = cut && (cut.kind === 'intro' ? (cut.t < cut.dur - 0.7 ? 'intro' : '') : cut.kind === 'boss' ? (cut.t < cut.dur - 0.8 ? 'boss' : '') : '') || '';
    this.set('film', k, (v) => { this.hud.classList.toggle('away', !!v); this.hud.classList.toggle('scope', v === 'boss'); if (v === 'boss') this.e.name.textContent = BOSSES[cut.e.bossType].name; });
  }
  event(t, d) {
    if (t === 'msg') this.msg(d.text, d.cat); else if (t === 'say') this.say(d); else if (t === 'achievement') this.msg(`${d.name}. Skill point, press K`, 'ach'); else if (t === 'skillpoint' && d.reason !== 'achievement') this.msg('Skill point, press K', 'ach'); else if (t === 'start') { this.c.clear(); this.e.feed.innerHTML = ''; this.e.note.classList.remove('lit'); this.hush = 0; this.sayPool.forEach((s) => { s.t = 0; }); }
    if (t === 'progress' && this.cur === 'skills') this.open('skills', true);
  }

  // ---------------------------------------------------------------- menus
  open(name, keep = false) {
    if (!keep && this.cur && name !== this.cur) this.stack.push(this.cur); this.cur = name; const s = el('section', 'screen'); s.dataset.s = name; this['s_' + name](s); const focus = keep && document.activeElement?.dataset?.id; this.menus.replaceChildren(s); this.root.classList.remove('play'); this.hud.classList.toggle('hide', !this.act.running() || name === 'over');
    (focus && s.querySelector(`[data-id="${focus}"]:not(:disabled)`) || s.querySelector('button:not(:disabled), input, select'))?.focus({ preventScroll: true });
  }
  back() { const p = this.stack.pop(); if (p) { this.cur = null; this.open(p, true); } else if (this.act.running()) this.act.resume(); }
  close() { this.cur = null; this.stack = []; this.menus.replaceChildren(); this.hud.classList.remove('hide'); this.root.classList.add('play'); document.activeElement?.blur?.(); }
  menu(s, items) { const m = el('nav', 'menu'); items.forEach(([label, fn, main]) => { const b = el('button', main ? 'main' : ''); b.type = 'button'; b.textContent = label; b.onclick = () => { this.act.click(); fn(b); }; m.append(b); }); m.onkeydown = (e) => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const l = [...m.children], i = l.indexOf(document.activeElement); l[(i + k + l.length) % l.length].focus(); }; s.append(m); return m; }
  addBack(s, label = 'Back') { const b = el('button', 'back'); b.type = 'button'; b.textContent = label; b.onclick = () => { this.act.click(); this.back(); }; s.append(b); }
  s_title(s) {
    this.stack = []; s.append(el('h1', '', '<span>Red Zone</span><span>2</span>'), el('p', 'lede', 'You held Sector 7 for a year. The Zone has grown over its walls, and it wants the cure back.'));
    const nl = () => `Night mode: ${this.settings.nightMode ? 'on' : 'off'}`; this.menu(s, [['Enter the Red Zone', () => (this.settings.briefed ? this.act.start() : this.open('briefing')), true], ['Briefing', () => this.open('briefing')], ['Skill tree', () => this.open('skills')], ['Controls', () => this.open('controls')], ['Settings', () => this.open('settings')], [nl(), (b) => { this.settings.nightMode = !this.settings.nightMode; this.act.save(); b.textContent = nl(); }], ['Credits', () => this.open('credits')]]);
    const best = this.act.best(); if (best.score) s.append(el('p', 'foot num', `Best run: ${fmt(best.score)} points, wave ${best.wave}`)); if (!matchMedia('(any-pointer: fine)').matches) s.append(el('p', 'lede', 'You need a mouse and keyboard to play.'));
  }
  s_briefing(s) { s.classList.add('full'); s.append(el('h2', '', 'Briefing')); s.append(el('div', 'prose', STORY.map((p) => `<p>${p}</p>`).join(''))); const m = this.menu(s, [['Enter the Red Zone', () => { this.settings.briefed = true; this.act.save(); this.act.start(); }, true], ['Back', () => this.back()]]); m.style.marginTop = '26px'; }
  s_pause(s) { s.append(el('h2', '', 'Paused')); this.menu(s, [['Resume', () => this.act.resume(), true], ['Skill tree', () => this.open('skills')], ['Controls', () => this.open('controls')], ['Settings', () => this.open('settings')], ['Restart', () => this.act.start()], ['Main menu', () => this.act.quit()]]); }
  s_over(s) { this.stack = []; const r = this.result; s.append(el('h2', '', 'Zone overrun'), el('p', 'lede', r.record ? 'Sector 7 has fallen, but nobody has ever held it longer.' : 'Sector 7 has fallen. The Zone keeps growing.')); s.append(el('div', 'res num', `<span>Score</span><b class="${r.record ? 'best' : ''}">${fmt(r.score)}</b><span>Zones held</span><b>${r.held || 0}</b><span>Waves survived</span><b>${r.wave - 1}</b><span>Kills</span><b>${fmt(r.kills)}</b><span>Best streak</span><b>${Math.floor(r.maxCombo)}</b><span>Time held</span><b>${clock(r.time)}</b><span>Best score</span><b>${fmt(r.best)}</b>`)); this.menu(s, [['Go back in', () => this.act.start(), true], ['Skill tree', () => this.open('skills')], ['Main menu', () => this.act.quit()]]); }
  s_controls(s) { s.classList.add('full'); s.append(el('h2', '', 'Controls')); s.append(el('dl', 'keys', KEYS.map(([k, d]) => `<div><dt>${k}</dt><dd>${d}</dd></div>`).join(''))); this.addBack(s); }
  s_credits(s) { s.classList.add('full'); s.append(el('h2', '', 'Credits')); s.append(el('div', 'prose', '<p>Created by Fabio Votta.</p><p>The original Red Zone (2025) was developed with Cursor AI. Red Zone 2 was built with Claude and Three.js.</p><p>Every model, texture, sound and note of music is generated in your browser from code.</p><p>Special thanks to all the players who will defend the Red Zone, but especially the Fennec!</p>')); this.addBack(s); }
  s_skills(s) {
    s.classList.add('full'); const pr = this.game.progress; s.append(el('h2', '', 'Skill tree'), el('p', 'pts', pr.skillPoints ? `<b class="num">${pr.skillPoints}</b> ${pr.skillPoints === 1 ? 'point' : 'points'} to spend` : 'No points to spend. Earn them from achievements, bosses and every third wave.')); const l = el('div', 'skills');
    for (const k of SKILLS) { const v = pr.skills[k.id], r = el('div', 'sk', `<b>${k.name}</b><span>${k.desc}</span><div class="pips" role="img" aria-label="Level ${v} of 5">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</div>`), b = el('button'); b.type = 'button'; b.dataset.id = k.id; b.textContent = v >= 5 ? 'Maxed' : 'Upgrade'; b.disabled = v >= 5 || !pr.skillPoints; b.onclick = () => { if (this.game.upgrade(k.id)) this.act.click(true); this.open('skills', true); }; r.append(b); l.append(r); }
    s.append(l, el('div', 'ach', ACHIEVEMENTS.map((a) => `<div class="${pr.achievements.includes(a.id) ? 'got' : ''}"><b>${a.name}</b>${a.desc}</div>`).join(''))); this.addBack(s);
  }
  s_settings(s) {
    s.classList.add('full'); s.append(el('h2', '', 'Settings')); const f = el('div', 'set'), c = this.settings, row = (label, input) => { const l = el('label'); l.append(el('span', '', label), input); f.append(l); }, range = (k, label) => { const i = el('input'); i.type = 'range'; i.min = 0; i.max = 100; i.value = Math.round(c[k] * 100); i.oninput = () => { c[k] = i.value / 100; this.act.save(); }; row(label, i); }, check = (k, label) => { const i = el('input'); i.type = 'checkbox'; i.checked = c[k]; i.onchange = () => { c[k] = i.checked; this.act.save(); }; row(label, i); };
    range('sfx', 'Sound effects'); range('music', 'Music'); const sel = el('select'); GFX.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; o.selected = v === c.quality; sel.append(o); }); sel.onchange = () => { c.quality = sel.value; this.act.save(); this.act.quality(); }; row('Graphics quality', sel); check('shake', 'Screen shake'); check('flash', 'Camera flashes'); check('cinematic', 'Cinematic camera'); check('damageNumbers', 'Damage numbers'); check('showFps', 'Show frame rate');
    const r = el('div', 'row'), d = el('button', 'txt'), p = el('button', 'txt'); d.type = p.type = 'button'; d.textContent = 'Restore default settings'; d.onclick = () => { this.act.defaults(); this.open('settings', true); }; p.textContent = 'Reset skills and achievements'; p.onclick = () => { if (p.dataset.sure) { this.act.wipe(); p.textContent = 'Progress reset'; p.disabled = true; } else { p.dataset.sure = 1; p.textContent = 'Click again to erase all progress'; } }; r.append(d, p); f.append(r); s.append(f); this.addBack(s);
  }
}
