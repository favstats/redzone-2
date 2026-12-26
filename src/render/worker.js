// Sculpts one model off the main thread and hands back raw buffers.
import * as B from './bodies.js';
import * as K from './hulks.js';
const ALL = { ...B, ...K };
self.onmessage = ({ data: { id, name } }) => {
  const d = (ALL[name + 'Def'] || B.companionDefs[name])(), move = [];
  const geos = d.nodes.map((n) => { if (!n.geo) return null; const o = { a: {}, i: n.geo.index && new Uint32Array(n.geo.index.array) }; if (o.i) move.push(o.i.buffer); for (const [k, v] of Object.entries(n.geo.attributes)) { const x = new Float32Array(v.array); o.a[k] = [x, v.itemSize]; move.push(x.buffer); } return o; });
  self.postMessage({ id, geos }, move);
};
