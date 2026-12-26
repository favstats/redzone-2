// How each place looks. Pairs are [dusk, night]. Teal and red-orange stay out of the scenery on
// purpose: they are reserved for what helps you and what hurts you.
export const LOOK = {
  yard: { fog: ['#6b3230', '#2a1218'], top: ['#4a585f', '#40586a'], mid: ['#735a50', '#3a3038'], low: ['#a8583a', '#5a2424'], sun: ['#f3cdb0', '#b2c9e6'], hemi: ['#8496a0', '#40566c'], hg: ['#33251f', '#1a1218'], flood: '#ffbd78', haze: [1.0, 0.94, 0.88], grass: 1,
    a: [0.150, 0.166, 0.172], b: [0.235, 0.240, 0.232], slab: [5.6, 4.6], soil: 0, gravel: 0, wet: 0, plank: 0 },
  rail: { fog: ['#6a5236', '#262019'], top: ['#6c6a5c', '#46525c'], mid: ['#94765a', '#40382f'], low: ['#c08a4c', '#5c4226'], sun: ['#ffd9a6', '#c2cfdc'], hemi: ['#a09c8c', '#4a5862'], hg: ['#3a2e1f', '#1c1712'], flood: '#ffcf8a', haze: [1.08, 0.96, 0.78], grass: 0.35,
    a: [0.165, 0.150, 0.128], b: [0.235, 0.215, 0.182], slab: [9.0, 9.0], soil: 0.1, gravel: 1, wet: -0.05, plank: 0 },
  ward: { fog: ['#4c5648', '#1b231f'], top: ['#5c6c6c', '#3a4c50'], mid: ['#7c8474', '#343c38'], low: ['#a4a27c', '#4a5040'], sun: ['#eef0d8', '#bcd2dc'], hemi: ['#a2b2ac', '#4c6064'], hg: ['#2c2f26', '#161a18'], flood: '#e6f0dc', haze: [0.92, 1.02, 0.90], grass: 0.7,
    a: [0.095, 0.102, 0.104], b: [0.150, 0.156, 0.154], slab: [13.0, 7.0], soil: 0, gravel: 0, wet: 0.01, plank: 0 },
  docks: { fog: ['#4a5866', '#161e29'], top: ['#60707e', '#36485c'], mid: ['#7e8a94', '#323c48'], low: ['#98a0a4', '#465260'], sun: ['#e4e8ea', '#b4c8e4'], hemi: ['#9cb0c0', '#4a627a'], hg: ['#23272c', '#12151a'], flood: '#eef2f4', haze: [0.88, 0.97, 1.08], grass: 0.2,
    a: [0.118, 0.132, 0.144], b: [0.190, 0.202, 0.212], slab: [3.4, 11.0], soil: 0, gravel: 0, wet: 0.045, plank: 1 },
  nest: { fog: ['#453644', '#1a1220'], top: ['#4a4456', '#2c2e44'], mid: ['#5e4856', '#302838'], low: ['#84525c', '#46202c'], sun: ['#e4d2d8', '#b8b8dc'], hemi: ['#9490a4', '#524e70'], hg: ['#2a2028', '#17111a'], flood: '#e6ccd8', haze: [0.98, 0.90, 0.98], grass: 1.5,
    a: [0.096, 0.092, 0.102], b: [0.152, 0.144, 0.154], slab: [5.6, 4.6], soil: 1, gravel: 0, wet: 0.03, plank: 0 },
};
// Which two looks blend at a point of the strip, and how far along the change is.
export function lookAt(level, x) {
  if (!level) return ['yard', 'yard', 0]; const s = level.at(x); if (s.type === 'zone') return [s.theme, s.theme, 0];
  const n = level.sections[s.i + 1], t = Math.max(0, Math.min(1, ((x - s.x0) / (s.x1 - s.x0) - 0.15) / 0.7)); return [s.theme, n ? n.theme : s.theme, t * t * (3 - 2 * t)];
}
