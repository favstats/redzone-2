// Menus and heads-up display. Plain DOM; every write is cached so an idle HUD costs nothing.
import './style.css';
import { ARENA, PREP_TIME, waveLength, TURRETS, SKILLS, ACHIEVEMENTS, STORY, DIRECTIONS, BOSSES } from '../sim/data.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const fmt = (n) => Math.floor(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEYS = [['W A S D', 'Move'], ['Mouse', 'Aim'], ['Left click', 'Fire, hold for automatic'], ['R', 'Reload'], ['Shift', 'Sprint'], ['Space', 'Dash, with a moment of cover'], ['1 to 8, wheel', 'Switch weapon'], ['T', 'Place turret'], ['Tab', 'Change turret type'], ['B', 'Place barricade'], ['V', 'Plant vines'], ['M', 'Lay mine'], ['H', 'Healing platform for companions'], ['Q', 'Special ability'], ['K', 'Skill tree'], ['F', 'Damage numbers on or off'], ['Esc', 'Pause']];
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
      <canvas class="map" width="400" height="260"></canvas><div class="fps num hide"></div>
      <div class="boss"></div><div class="feed" aria-live="polite"></div>
      <div class="combo" style="opacity:0"><b class="num"></b><small>kill streak</small></div>
      <div class="bl"><div class="power hide">Power mode</div><div class="hp"><b class="num"></b><small></small></div><div class="bar"><i class="lag"></i><i></i></div><div class="stam"><i></i></div></div>
      <div class="guns">${this.game.weapons.map((w, i) => `<div class="gun"><em>${i + 1}</em>${ico('gun' + i)}<s class="num"></s><div class="nm">${w.short || w.name}</div><div class="am num"></div><u style="transform:scaleX(0)"></u></div>`).join('')}</div>
      <div class="kit"><div class="tt"></div>
        <div class="it" data-k="turrets"><em>T</em>${ico('turret0')}<b class="num"></b></div><div class="it" data-k="barricades"><em>B</em>${ico('barricade')}<b class="num"></b></div><div class="it" data-k="vines"><em>V</em>${ico('vines')}<b class="num"></b></div>
        <div class="it" data-k="mines"><em>M</em>${ico('mine')}<b class="num"></b></div><div class="it" data-k="platformCD"><em>H</em>${ico('platform')}<i></i><p class="num"></p></div><div class="it word" data-k="specialCD"><em>Q</em><i></i><p class="num"></p></div></div>
      <div class="bars"><div class="name"></div></div>
      <svg class="cross" viewBox="-22 -22 44 44"><g fill="none" stroke="#efe6cf" stroke-width="2"><path class="arms"/><circle class="ring" r="17" stroke="#e2a24a" stroke-width="3" pathLength="1" stroke-dasharray="0 1" transform="rotate(-90)"/></g><circle r="1.4" fill="#efe6cf"/></svg>`;
    this.root.append(h);
    this.e = { wave: q('.wave span'), dir: q('.wave small'), phase: q('.phase'), line: q('.tl .line'), lineI: q('.tl .line i'), score: q('.score'), map: q('.map').getContext('2d'), fps: q('.fps'), boss: q('.boss'), feed: q('.feed'), combo: q('.combo'), comboB: q('.combo b'), bl: q('.bl'), power: q('.power'), hp: q('.hp b'), hpS: q('.hp small'), hpI: q('.bar i:not(.lag)'), hpL: q('.bar .lag'), stam: q('.stam i'), guns: [...h.querySelectorAll('.gun')], tt: q('.tt'), its: [...h.querySelectorAll('.it')], cross: q('.cross'), arms: q('.arms'), ring: q('.ring') };
    this.e.name = q('.name'); this.sayPool = Array.from({ length: 8 }, () => { const s = el('div', 'say hide', '<span></span>'); h.prepend(s); return { el: s, sp: s.firstChild, t: 0 }; });
    this.arrows = Array.from({ length: 12 }, () => { const a = el('div', 'arrow hide'); h.append(a); return a; });
  }

  update(dt, mouse, fps) {
    const g = this.game, p = g.player, e = this.e, S = (k, v, f) => this.set(k, v, f), sx = (n) => `scaleX(${Math.max(0, Math.min(1, n)).toFixed(3)})`;
    S('w', g.wave, (v) => { e.wave.textContent = `Wave ${v}`; }); const prep = g.waveTime <= PREP_TIME, len = waveLength(g.wave), left = Math.ceil(prep ? PREP_TIME - g.waveTime : len - g.waveTime), dir = DIRECTIONS[g.waveDirection].toLowerCase();
    S('ph', `${prep}|${left}|${dir}`, () => { e.phase.textContent = prep ? `Prepare. They come from the ${dir} in ${left}s` : `Hold the line for ${left}s`; e.phase.classList.toggle('warn', prep && left <= 5); e.line.classList.toggle('hot', !prep); });
    S('ln', sx(prep ? g.waveTime / PREP_TIME : (g.waveTime - PREP_TIME) / (len - PREP_TIME)), (v) => { e.lineI.style.transform = v; });
    S('sc', `${g.score}|${g.kills}`, () => { e.score.innerHTML = `${fmt(g.score)}<small>${fmt(g.kills)} kills</small>`; });
    S('hp', Math.ceil(p.hp), (v) => { e.hp.textContent = v; }); S('hm', p.hpMax, (v) => { e.hpS.textContent = `of ${v} health`; }); S('hb', sx(p.hp / p.hpMax), (v) => { e.hpI.style.transform = e.hpL.style.transform = v; }); S('lo', p.hp < p.hpMax * 0.3, (v) => e.bl.classList.toggle('low', v)); S('st', sx(p.stam / p.stamMax), (v) => { e.stam.style.transform = v; });
    S('pw', g.powerT > 0 ? Math.ceil(g.powerT) : g.boostT > 0 ? -Math.ceil(g.boostT) : 0, (v) => { e.power.classList.toggle('hide', !v); e.power.textContent = v > 0 ? `Power mode ${v}s` : `Turret boost ${-v}s`; });
    g.weapons.forEach((w, i) => { const n = e.guns[i], on = i === p.weapon; S('g' + i, `${on}|${w.unlocked}|${w.mag}|${w.reserve}`, () => { n.classList.toggle('on', on); n.classList.toggle('none', !w.unlocked); n.classList.toggle('dry', w.mag === 0); n.querySelector('s').textContent = w.unlocked ? w.mag + w.reserve : ''; n.querySelector('.am').innerHTML = `${w.mag}<small>${w.reserve}</small>`; }); if (on) S('rl' + i, p.reloadT > 0 ? sx(1 - p.reloadT / p.reloadDur) : 'scaleX(0)', (v) => { n.querySelector('u').style.transform = v; }); });
    const T = TURRETS[p.turretType]; S('tt', p.turretType, (v) => { e.tt.innerHTML = `<b>${T.name} turret</b>, costs ${T.cost}`; e.its[0].querySelector('.ico').style.setProperty('--i', `url(${this.icons['turret' + v]})`); });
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
    const V = this.view, W = V.gfx.w, H = V.gfx.h, off = []; for (const e of this.game.enemies) { const q = V.project(e.x, e.y, 1); if (q.on) continue; const dx = q.x - W / 2, dy = q.y - H / 2; off.push({ a: Math.atan2(dy, dx), d: Math.hypot(e.x - this.game.player.x, e.y - this.game.player.y), b: e.bossType }); }
    off.sort((a, b) => (b.b ? 1 : 0) - (a.b ? 1 : 0) || a.d - b.d); const used = []; let n = 0; for (const o of off) { if (n >= this.arrows.length) break; if (used.some((u) => Math.abs(Math.atan2(Math.sin(u - o.a), Math.cos(u - o.a))) < 0.16)) continue; used.push(o.a); const A = this.arrows[n++], c = Math.cos(o.a), s = Math.sin(o.a), k = Math.min((W / 2 - 34) / Math.abs(c || 1e-6), (H / 2 - 34) / Math.abs(s || 1e-6)); A.className = o.b ? 'arrow boss-a' : 'arrow'; A.style.transform = `translate(${W / 2 + c * k}px, ${H / 2 + s * k}px) rotate(${o.a}rad)`; A.style.opacity = Math.max(0.35, 1 - o.d / 1300); } for (; n < this.arrows.length; n++) this.arrows[n].className = 'arrow hide';
  }
  drawMap() {
    const c = this.e.map, g = this.game, k = 400 / ARENA.w; c.clearRect(0, 0, 400, 260); c.strokeStyle = '#8a2a1a'; c.lineWidth = 3; c.beginPath(); c.arc(200, 130, 72, 0, 7); c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1; const d = (x, y, r, col) => { c.fillStyle = col; c.fillRect(x * k - r, y * k - r, r * 2, r * 2); };
    c.fillStyle = '#e2a24a'; const s = g.waveDirection, f = g.waveTime <= PREP_TIME ? 0.5 + 0.5 * Math.sin(performance.now() / 160) : 0.35; c.globalAlpha = f; if (s === 0) c.fillRect(0, 0, 400, 7); if (s === 2) c.fillRect(0, 253, 400, 7); if (s === 1) c.fillRect(393, 0, 7, 260); if (s === 3) c.fillRect(0, 0, 7, 260); c.globalAlpha = 1;
    for (const h of g.hazards) { c.globalAlpha = 0.4; c.fillStyle = h.type === 'ice' ? '#8fc4e0' : h.type === 'lava' ? '#ff6a2a' : '#c9c4b4'; c.beginPath(); c.arc(h.x * k, h.y * k, h.r * k, 0, 7); c.fill(); c.globalAlpha = 1; } for (const b of g.barricades) d(b.x, b.y, 4, '#8d8676'); for (const t of g.turrets) d(t.x, t.y, 4, '#d6ccb4'); for (const v of g.vines) d(v.x, v.y, 3, '#7fae58'); for (const q of g.pickups) d(q.x, q.y, q.type === 'weapon' ? 5 : 2.5, q.type === 'weapon' ? '#ffcf6a' : '#9fb8a6'); for (const e of g.enemies) d(e.x, e.y, e.bossType ? 9 : 3.6, e.bossType ? '#ff7a3a' : '#d8482c'); for (const a of g.allies) d(a.x, a.y, 4.5, '#7fd0c2');
    const p = g.player; c.save(); c.translate(p.x * k, p.y * k); c.rotate(p.angle); c.fillStyle = '#fff6dc'; c.beginPath(); c.moveTo(11, 0); c.lineTo(-7, 7); c.lineTo(-7, -7); c.fill(); c.restore();
  }
  say(o) {
    const g = this.game, near = Math.hypot(o.owner.x - g.player.x, o.owner.y - g.player.y); let s = this.sayPool.find((q) => q.t > 0 && q.owner === o.owner) || this.sayPool.find((q) => q.t <= 0); if (!s) { if (near > 500) return; s = this.sayPool.reduce((a, b) => (a.t < b.t ? a : b)); }
    s.owner = o.owner; s.t = o.life; s.sp.textContent = o.text; s.el.style.color = o.color || ''; s.el.style.fontSize = `${15 * (o.scale || 1)}px`; s.el.classList.remove('hide'); s.w = s.el.offsetWidth; s.h = s.el.offsetHeight; s.on = true;
  }
  drawSays(dt) {
    const rows = []; for (const s of this.sayPool) { if (!s.on) continue; s.t -= dt; const o = s.owner; if (s.t <= 0 || !o) { s.on = false; s.el.classList.add('hide'); continue; } const q = this.view.project(o.x, o.y, o.bossType ? 6 : o.isPlayer ? 3 : 2.9); s.el.style.visibility = q.x < -60 || q.y < -20 || q.x > this.view.gfx.w + 60 || q.y > this.view.gfx.h + 80 ? 'hidden' : ''; let x = Math.max(8, Math.min(this.view.gfx.w - s.w - 8, q.x - s.w / 2)), y = q.y - s.h; for (const r of rows) if (Math.abs(r.x - x) < (r.w + s.w) / 2 && Math.abs(r.y - y) < s.h) y = r.y - s.h - 3; rows.push({ x, y, w: s.w }); s.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; s.el.style.opacity = Math.min(1, s.t * 4); }
  }
  msg(text, cat = 'info') {
    if (cat === 'boss' && this.settings.cinematic && this.view.dir.kind === 'boss') return; // the entrance already says it
    const f = this.e.feed, n = el('p', { wave: 'wave-m', boss: 'boss-m', warn: 'warn-m', denied: 'denied-m', ally: 'ally-m', special: 'special-m', ach: 'ach-m' }[cat] || ''); if (cat === 'denied') f.querySelectorAll('.denied-m').forEach((x) => x.remove());
    n.textContent = cat === 'boss' ? text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace('Appears!', 'appears') : text; const t = cat === 'wave' || cat === 'boss' ? 3 : cat === 'denied' ? 1.4 : cat === 'ach' ? 4 : 2.6; n.style.setProperty('--t', t + 's'); f.append(n); setTimeout(() => n.remove(), t * 1000); while (f.children.length > 4) f.firstChild.remove();
  }
  // While the camera has the floor the instruments step back; a boss gets its name on screen.
  film(cut) {
    const k = cut && (cut.kind === 'intro' ? (cut.t < cut.dur - 0.7 ? 'intro' : '') : cut.kind === 'boss' ? (cut.t < cut.dur - 0.8 ? 'boss' : '') : '') || '';
    this.set('film', k, (v) => { this.hud.classList.toggle('away', !!v); this.hud.classList.toggle('scope', v === 'boss'); if (v === 'boss') this.e.name.textContent = BOSSES[cut.e.bossType].name; });
  }
  event(t, d) {
    if (t === 'msg') this.msg(d.text, d.cat); else if (t === 'say') this.say(d); else if (t === 'streak') this.msg(`${d.n} kill streak`, 'special'); else if (t === 'power' && d.on) this.msg('Power mode. Double shots, faster fire', 'special'); else if (t === 'unlock') this.msg(`${d.w.name} recovered, press ${d.i + 1}`, 'special'); else if (t === 'achievement') this.msg(`${d.name}. ${d.desc}`, 'ach'); else if (t === 'skillpoint') this.msg('Skill point earned, press K', 'ach'); else if (t === 'start') { this.c.clear(); this.e.feed.innerHTML = ''; this.sayPool.forEach((s) => { s.t = 0; }); }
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
  s_over(s) { this.stack = []; const r = this.result; s.append(el('h2', '', 'Zone overrun'), el('p', 'lede', r.record ? 'Sector 7 has fallen, but nobody has ever held it longer.' : 'Sector 7 has fallen. The Zone keeps growing.')); s.append(el('div', 'res num', `<span>Score</span><b class="${r.record ? 'best' : ''}">${fmt(r.score)}</b><span>Waves survived</span><b>${r.wave - 1}</b><span>Kills</span><b>${fmt(r.kills)}</b><span>Best streak</span><b>${Math.floor(r.maxCombo)}</b><span>Time held</span><b>${clock(r.time)}</b><span>Best score</span><b>${fmt(r.best)}</b>`)); this.menu(s, [['Go back in', () => this.act.start(), true], ['Skill tree', () => this.open('skills')], ['Main menu', () => this.act.quit()]]); }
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
