// Sculpts models and builds the solid parts of sections off the main thread; hands back raw buffers.
import * as B from './bodies.js';
import * as K from './hulks.js';
import * as F from './foes.js';
import { Mesher } from './kit.js';
import { parts } from './blocks.js';
const ALL = { ...B, ...K, ...F };
self.onmessage = ({ data: { id, name, s } }) => {
  if (s) return section(id, s);
  const d = (ALL[name + 'Def'] || B.companionDefs[name])(), move = [];
  const geos = d.nodes.map((n) => { if (!n.geo) return null; const o = { a: {}, i: n.geo.index && new Uint32Array(n.geo.index.array) }; if (o.i) move.push(o.i.buffer); for (const [k, v] of Object.entries(n.geo.attributes)) { const x = new Float32Array(v.array); o.a[k] = [x, v.itemSize]; move.push(x.buffer); } return o; });
  self.postMessage({ id, geos }, move);
};
function section(id, s) {
  const out = {}, move = [], P = parts(s); let sign = null;
  for (const k in P) {
    const b = new Mesher(), r = P[k](b); if (k === 'skyline') sign = r; if (!b.list.length) { out[k] = null; continue; }
    const g = b.build(), o = (out[k] = { a: {}, i: new Uint32Array(g.index.array), r: [...g.boundingSphere.center.toArray(), g.boundingSphere.radius] }); move.push(o.i.buffer); for (const [n, v] of Object.entries(g.attributes)) { const x = new Float32Array(v.array); o.a[n] = [x, v.itemSize]; move.push(x.buffer); }
  }
  self.postMessage({ id, out, sign }, move);
}
