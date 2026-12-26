// The bodies are only for the eye, but they must never explode, sink or vanish all at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ragdolls } from '../src/render/ragdoll.js';

// A stand-in for an instanced rig: a torso, a head, two arms and two legs.
function rig() {
  const root = new THREE.Object3D(), n = {}, parts = [];
  for (const [name, parent, p, s] of [['torso', null, [0, 1.2, 0], [0.5, 0.6, 0.3]], ['head', 'torso', [0, 0.45, 0], [0.25, 0.3, 0.25]], ['armL', 'torso', [0.35, 0.2, 0], [0.14, 0.7, 0.14]], ['armR', 'torso', [-0.35, 0.2, 0], [0.14, 0.7, 0.14]], ['legL', null, [0.14, 0.9, 0], [0.18, 0.9, 0.18]], ['legR', null, [-0.14, 0.9, 0], [0.18, 0.9, 0.18]]]) {
    const o = new THREE.Object3D(); o.position.set(...p); (parent ? n[parent] : root).add(o); n[name] = o; const g = new THREE.BoxGeometry(...s); if (name !== 'torso') g.translate(0, (name === 'head' ? 1 : -1) * s[1] / 2, 0); parts.push({ name, o, m: { geometry: g } });
  }
  root.updateMatrixWorld(true); return { root, n, parts, shown: () => true };
}
const place = (r, x, z) => { r.root.position.set(x, 0, z); r.root.updateMatrixWorld(true); };
const gap = (d) => Math.max(0, ...d.bodies.filter((b) => b.a && !b.loose).map((b) => { const p = b.par.rot(b.a[0], b.a[1], b.a[2], [0, 0, 0]), q = b.rot(b.a[3], b.a[4], b.a[5], [0, 0, 0]); return Math.hypot(b.par.x + p[0] - b.x - q[0], b.par.y + p[1] - b.y - q[1], b.par.z + p[2] - b.z - q[2]); }));

test('bodies fall, stay in one piece, rest on the ground and go to sleep', () => {
  for (let k = 0; k < 60; k++) { // every fall is different, so judge many: how far a joint opens, and for how long
    const w = new Ragdolls(30), r = rig(); place(r, 0, 0); const d = w.spawn(r, { ang: 0.4, pow: 1.4, tear: 0, col: [1, 0, 0] }); let worst = 0, open = 0;
    for (let i = 0; i < 600; i++) { w.step(1 / 60); const g = gap(d); worst = Math.max(worst, g); if (g > 0.05) open++; for (const b of d.bodies) assert.ok(Number.isFinite(b.x + b.y + b.z + b.qw)); }
    assert.ok(worst < 0.1, `joints came apart by ${worst}`); assert.ok(open <= 6, `open for ${open} frames`); assert.ok(d.sleep, 'never settled'); assert.ok(d.main.y > 0 && d.main.y < 0.6, `rests at ${d.main.y}`);
  }
});
test('past the limit only the oldest bodies go, never the whole field', () => {
  const w = new Ragdolls(12), r = rig(); for (let i = 0; i < 40; i++) { place(r, (i % 8) * 2, (i >> 3) * 2); w.spawn(r, { pow: 0.6, id: i }); w.step(1 / 60); } const last = w.list[w.list.length - 1];
  for (let i = 0; i < 300; i++) w.step(1 / 60); assert.equal(w.list.length, 12); assert.ok(w.list.includes(last));
});
test('an explosion wakes sleeping bodies and throws them outward', () => {
  const w = new Ragdolls(30), r = rig(); place(r, 2, 0); const d = w.spawn(r, { pow: 0.3 }); for (let i = 0; i < 600; i++) w.step(1 / 60); const x = d.main.x; assert.ok(d.sleep);
  w.push(0, 0, 4, 8); assert.ok(!d.sleep); for (let i = 0; i < 90; i++) w.step(1 / 60); assert.ok(d.main.x > x + 0.5, `moved ${d.main.x - x}`);
});
test('hidden parts are left out and long frames do not blow the solver up', () => {
  const w = new Ragdolls(30), r = rig(); place(r, 0, 0); r.shown = (o) => o !== r.n.armL; const d = w.spawn(r, { pow: 1.7, tear: 1, blast: { x: -1, z: 0, r: 3 } }); assert.equal(d.bodies.length, 5); for (let i = 0; i < 200; i++) w.step(i % 3 ? 1 / 60 : 0.4); for (const b of d.bodies) assert.ok(Math.abs(b.x) < 40 && b.y > -0.3 && b.y < 8);
});
