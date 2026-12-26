import '@fontsource/saira-extra-condensed/600.css';
import '@fontsource/saira-extra-condensed/700.css';
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource-variable/saira';
import './ui/style.css';
import { Game } from './sim/game.js';
import { View } from './render/view.js';
import { SPOT } from './render/director.js';
import { UI } from './ui/ui.js';
import { Audio } from './audio/audio.js';

// ------------------------------------------------------------------ saved data
const DEFAULTS = { sfx: 0.75, music: 0.6, quality: 'high', shake: true, flash: true, damageNumbers: true, showFps: false, nightMode: false, cinematic: true, briefed: false };
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem('redzone2.' + k) || '{}') }; } catch { return { ...d }; } };
const store = (k, v) => { try { localStorage.setItem('redzone2.' + k, JSON.stringify(v)); } catch { /* private window: play on without saving */ } };
const settings = load('settings', DEFAULTS), best = load('best', { score: 0, wave: 0 }), saved = load('progress', {});
if (matchMedia('(prefers-reduced-motion: reduce)').matches && !settings.asked) { settings.asked = true; settings.cinematic = false; if (!localStorageHas('settings')) { settings.shake = false; settings.flash = false; } }
function localStorageHas(k) { try { return localStorage.getItem('redzone2.' + k) !== null; } catch { return false; } }

const root = document.querySelector('#ui'); let canvas = document.querySelector('#game');
const loading = document.createElement('div'); loading.className = 'load'; loading.innerHTML = '<b>Red Zone 2</b><span>Rebuilding Sector 7</span><i></i>'; document.body.append(loading);
const bar = loading.querySelector('i');

const validSkills = saved.skills && typeof saved.skills === 'object' ? { health: 0, speed: 0, damage: 0, reload: 0, stamina: 0, pickupRange: 0, ...saved.skills } : null;
const game = new Game({ progress: validSkills ? { skillPoints: saved.skillPoints | 0, skills: validSkills, achievements: Array.isArray(saved.achievements) ? saved.achievements : [] } : null });
const audio = new Audio(settings); let view, ui, paused = false, inRun = false, overT = -1;

async function boot() {
  await Promise.all([600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Saira Extra Condensed"`).catch(() => {})));
  view = await View.create(canvas, game, settings, (p) => bar.style.setProperty('--p', p.toFixed(3))); bar.style.setProperty('--p', 1);
  ui = new UI(root, game, view, settings, { start, resume, quit, running: () => inRun, best: () => best, click: (b) => audio.click(b), save: () => { store('settings', settings); audio.volume(); }, defaults: () => { const q = settings.quality, b = settings.briefed; Object.assign(settings, DEFAULTS, { briefed: b }); store('settings', settings); audio.volume(); if (q !== settings.quality) rebuild(); }, quality: rebuild, wipe: () => { game.progress.skillPoints = 0; for (const k in game.progress.skills) game.progress.skills[k] = 0; game.progress.achievements.length = 0; game.applySkills(); store('progress', game.progress); } });
  game.on((t, d) => { audio.event(t, d, game.player.x); ui.event(t, d); if (t === 'progress') store('progress', game.progress); if (t === 'gameover') { overT = 2.2; const rec = d.score > best.score; if (rec) { best.score = d.score; best.wave = d.wave; store('best', best); } ui.result = { ...d, record: rec, best: best.score }; release(); } });
  ui.open('title'); loading.classList.add('done'); setTimeout(() => loading.remove(), 900); last = performance.now(); requestAnimationFrame(frame);
}
// Changing graphics quality rebuilds the renderer on a fresh canvas; the run carries on untouched.
async function rebuild() {
  loading.classList.remove('done'); document.body.append(loading); await new Promise((r) => setTimeout(r, 60)); const old = view, c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; old.dispose(); view = await View.create(canvas, game, settings, (p) => bar.style.setProperty('--p', p.toFixed(3)), old.defs); view.mode = inRun ? 'play' : 'title'; ui.view = view; if (location.search.includes('debug')) window.__rz.view = view; loading.classList.add('done'); setTimeout(() => loading.remove(), 900); last = performance.now();
}
function start() { audio.unlock(); release(); inRun = true; paused = false; overT = -1; const film = settings.cinematic && view.mode === 'title'; ui.close(); game.start(); if (film) { game.player.x = SPOT.x; game.player.y = SPOT.y; } audio.mode = 'play'; }
function resume() { if (!inRun || game.over) return; paused = false; ui.close(); last = performance.now(); audio.mode = 'play'; }
function pause(screen = 'pause') { if (!inRun || paused || game.over) return; paused = true; release(); ui.stack = []; ui.cur = null; ui.open(screen); audio.mode = 'pause'; }
function quit() { inRun = false; paused = false; overT = -1; game.playing = false; game.over = false; game.reset(); view.reset(); view.mode = 'title'; view.titleT = 0; audio.mode = 'title'; ui.cur = null; ui.stack = []; ui.open('title'); }

// ------------------------------------------------------------------ input
const keys = new Set(), mouse = { x: innerWidth * 0.62, y: innerHeight * 0.45, down: false, tap: false }; // tap keeps a click that starts and ends between two frames
const release = () => { keys.clear(); mouse.down = mouse.tap = false; game.input.fire = false; };
const playing = () => inRun && !paused && game.playing;
const TAPS = { KeyR: () => game.reload(), Space: () => game.dash(), Tab: () => game.cycleTurret(), KeyT: () => game.placeTurret(), KeyB: () => game.placeBarricade(), KeyV: () => game.placeVines(), KeyM: () => game.placeMine(), KeyH: () => game.placePlatform(), KeyQ: () => game.special(), KeyK: () => pause('skills'), KeyF: () => { settings.damageNumbers = !settings.damageNumbers; store('settings', settings); ui.msg(`Damage numbers ${settings.damageNumbers ? 'on' : 'off'}`); } };
addEventListener('keydown', (e) => {
  audio.unlock(); if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Escape') { e.preventDefault(); if (playing()) pause(); else if (ui?.cur && !(ui.cur === 'title' || ui.cur === 'over')) ui.back(); return; }
  if (playing()) view.dir.skip(); if (e.code === 'KeyK' && paused && ui.cur === 'skills') { ui.back(); return; } if (!playing()) return;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); keys.add(e.code); if (e.repeat) return; if (/^Digit[1-8]$/.test(e.code)) game.selectWeapon(+e.code[5] - 1); else TAPS[e.code]?.();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('pointerdown', (e) => { audio.unlock(); mouse.x = e.clientX; mouse.y = e.clientY; if (playing()) view.dir.skip(); if (e.button === 0 && playing()) { mouse.down = mouse.tap = true; e.preventDefault(); } });
addEventListener('pointerup', (e) => { if (e.button === 0) mouse.down = false; }); addEventListener('pointercancel', release);
addEventListener('contextmenu', (e) => { if (inRun) e.preventDefault(); });
let wheel = 0; addEventListener('wheel', (e) => { if (!playing()) return; wheel += e.deltaY; if (Math.abs(wheel) > 40) { game.cycleWeapon(Math.sign(wheel)); wheel = 0; } }, { passive: true });
addEventListener('blur', () => { release(); if (!window.__noblur) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); audio.suspend(document.hidden); });
addEventListener('resize', () => { if (view) { view.resize(); view.render(); } });

// ------------------------------------------------------------------ frame
let last = 0, fps = 60;
function tick(raw) {
  const k = (...c) => c.some((x) => keys.has(x)), i = game.input; if (playing()) { i.fire = mouse.down || mouse.tap; mouse.tap = false; i.mx = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0); i.my = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0); i.sprint = k('ShiftLeft', 'ShiftRight'); const a = view.aimAt(mouse.x, mouse.y); if (a) { i.aimX = a.x; i.aimY = a.y; } } simulate(raw);
}
function simulate(raw) {
  let dt = paused ? 0 : raw; if (view.stop > 0) { view.stop -= raw; dt *= 0.06; } else if (view.slowmo > 0) { view.slowmo -= raw; dt *= 0.42; } dt *= view.dir.rate; if (game.over) dt *= 0.5; // hit-stop and kill-cam
  if (inRun && dt > 0) for (let left = dt; left > 1e-6; left -= 1 / 60) game.update(Math.min(left, 1 / 60)); if (overT > 0 && (overT -= raw) <= 0) { ui.cur = null; ui.open('over'); audio.mode = 'title'; }
  view.update(dt, raw, { raw }); audio.update(game, view.rain); if (inRun && !paused) { ui.update(raw, mouse, fps); ui.film(view.dir.cut); }
}
function frame(now) {
  requestAnimationFrame(frame); const ms = Math.max(0, now - last); last = now; if (window.__hold) return; fps += (1000 / Math.max(1, ms) - fps) * 0.06; if (!view.gfx) return; tick(Math.min(0.05, ms / 1000)); view.render(); if (ms < 120) view.gfx.adapt(ms);
}
if (location.search.includes('debug')) window.__rz = { game, get ui() { return ui; }, audio, view: null, mouse, keys, step(n, bot) { window.__hold = true; for (let i = 0; i < n; i++) { if (bot) { bot(game); simulate(1 / 60); } else tick(1 / 60); } view.render(); }, pause, start, resume, quit };
boot().then(() => { if (window.__rz) { window.__rz.view = view; window.__rz.ready = Math.round(performance.now()); } }).catch((err) => { console.error(err); loading.querySelector('span').textContent = 'Red Zone 2 could not start. It needs a browser with WebGL 2 and hardware acceleration turned on.'; });
