// Turning numbers into colours.
//
// Quantities with a natural reference value use two hues that meet at that value. Directions use a ramp that ends where
// it starts, or in space the three primary colours for the three axes. All others use one ramp.

import { hasChains, hasRods, isFlat, isSurface } from '../scene.js';

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

const RAMPS = {
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6dcd59', '#b4de2c', '#fde725'],
  blues: ['#e3effa', '#b6d5f8', '#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96', '#0b2f63'],
  // From left (-180°) over down, right and up back to left. Up is light and down is dark, so it does not take colour vision.
  directions: ['#3d8fc9', '#4a5bb5', '#5b3a8e', '#a9477f', '#e07b39', '#efb03c', '#ece268', '#74c08d', '#3d8fc9'],
  diverging: ['#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#f7f7f2', '#fddbc7', '#f4a582', '#d6604d', '#b2182b'],
  // For surfaces. Its hues are not those of the other scales, so particles stand out from what they lie on, and it is grey in
  // the middle, so that a flat surface stands out from the background.
  curvature: ['#542788', '#7a6bac', '#a9a5cd', '#cbcbe0', '#dedddb', '#f3d3a5', '#f3b265', '#dc7f14', '#ad5206'],
};
const DARK = {
  blues: ['#1b2a40', '#1d4370', '#1f5ea3', '#2f7dcc', '#5597dd', '#86b8ec', '#bcd9f7', '#e8f3fd'],
  diverging: ['#7db8ea', '#5a93c8', '#47709a', '#3f5270', '#3a3f4a', '#6b4a4c', '#9c5550', '#cf6558', '#f2806e'],
  curvature: ['#b9a5ec', '#8f7cc4', '#685a94', '#4a4566', '#3a3f4a', '#5e4b38', '#8c6430', '#bf8228', '#f0a53c'],
};

/** 256 colours of a ramp, each packed the way WebGL reads four bytes. */
function table(stops) {
  const rgb = stops.map(hex), out = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const u = (i / 255) * (rgb.length - 1), k = Math.min(rgb.length - 2, Math.floor(u)), f = u - k;
    const [r, g, b] = rgb[k].map((v, c) => Math.round(v + f * (rgb[k + 1][c] - v)));
    out[i] = pack(r, g, b);
  }
  return out;
}

export const pack = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const unpack = (c) => `rgb(${c & 255}, ${(c >> 8) & 255}, ${(c >> 16) & 255})`;

const tables = new Map();
export function ramp(name, dark) {
  const key = `${name}:${dark}`;
  if (!tables.has(key)) tables.set(key, table((dark && DARK[name]) || RAMPS[name]));
  return tables.get(key);
}

/** Colours for chains: neighbours in the list are far apart in hue, and there are as many as there are chains. */
export function chainColour(i, dark) {
  const h = (i * 0.61803398875) % 1, s = 0.5 + 0.18 * ((i * 0.3819) % 1), l = (dark ? 0.6 : 0.52) + 0.1 * (((i * 7) % 5) / 4 - 0.5);
  const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return pack(f(0), f(8), f(4));
}

// from: 'engine' if the worker has to compute the values; the others follow from what each frame brings anyway.
// needs: a condition on the scene without which the quantity means nothing. range: fixed ends of the scale.
// centre: the reference value of a two-hue scale. floor: smallest half-width, so that numerical dust is not blown up.
export const QUANTITIES = {
  type: { label: 'Type', types: true },
  direction: { label: 'Direction', cyclic: ['←', '↓', '→', '↑', '←'], unit: '°' },
  axis: { label: 'Axis', cyclic: ['—', '\\', '|', '/', '—'], unit: '°', half: true },
  speed: { label: 'Speed', symbol: 'v', zero: true, from: 'engine' },
  force: { label: 'Force', symbol: 'F', zero: true, from: 'engine' },
  neighbours: { label: 'Number of neighbours', from: 'engine', steps: (scene) => (isSurface(scene) ? [[4, '≤4'], [5, '5'], [6, '6'], [7, '7'], [8, '≥8']] : null) },
  order: { label: 'Alignment with neighbours', range: [-1, 1], centre: 0, below: 'opposite', above: 'parallel', from: 'engine' },
  nematic: { label: 'Common axis with neighbours', range: [0, 1], from: 'engine' },
  hexatic: { label: 'Sixfold order', symbol: 'ψ₆', range: [0, 1], from: 'engine', needs: (scene) => isSurface(scene) && !hasRods(scene) },
  cluster: { label: 'Size of the cluster / N', range: [0, 1], from: 'engine' },
  chain: { label: 'Chain', chains: true, needs: hasChains },
  height: { label: 'Height', symbol: 'z', needs: (scene) => !isFlat(scene) },
};

/** What a curved surface can be coloured by. power: a surface that is s times larger has a value that is s^power times smaller. */
export const CURVATURES = {
  gauss: { label: 'Gaussian curvature', symbol: 'K', below: 'saddle', above: 'dome or bowl', power: 2 },
  mean: { label: 'Mean curvature', symbol: 'H', below: 'hollow', above: 'bulge', power: 1 },
};

/** The quantity to colour particles by at the moment, if there is any. */
export function shownQuantity(scene) {
  const quantity = QUANTITIES[scene.view.colour];
  return quantity?.needs && !quantity.needs(scene) ? undefined : quantity;
}
/** In space a direction has no single angle. Its three components then give red, green and blue. */
export const usesAxesColours = (scene, quantity = shownQuantity(scene)) => !!quantity?.cyclic && !isFlat(scene);
export const axesColour = (x, y, z, axis) => {
  const c = axis ? [x, y, z].map((v) => 45 + 200 * Math.abs(v)) : [x, y, z].map((v) => 140 + 100 * v);
  return pack(...c.map(Math.round));
};

/** A colour scale that adapts to the data, or stays put while it is held. */
export class ColourScale {
  constructor() {
    this.reset();
    this.held = false;
  }

  reset() {
    this.low = NaN;
    this.high = NaN;
  }

  /** Find the range that covers all but the most extreme few values. */
  adapt(values, quantity, scene) {
    if (quantity !== this.quantity) this.reset();          // the old range means nothing for another quantity
    this.quantity = quantity;
    this.steps = quantity.steps?.(scene) ?? null;
    this.centre = this.steps ? 6 : quantity.centre;
    const range = this.steps ? [4.4, 7.6] : quantity.cyclic ? [-180, 180] : quantity.range;
    if (range) {
      [this.low, this.high] = range;
      return;
    }
    const sorted = Float32Array.from(values).filter(Number.isFinite).sort();
    if (!sorted.length || (this.held && Number.isFinite(this.low))) return;
    const at = (q) => sorted[Math.round(q * (sorted.length - 1))];
    let low = quantity.zero ? 0 : at(0.02), high = at(0.98);
    if (!(high > low)) high = low + Math.max(1e-6, 0.1 * Math.abs(low));
    // Follow slowly, so the picture does not flicker, but jump if the range is far off.
    const width = this.high - this.low;
    const near = Math.abs(low - this.low) + Math.abs(high - this.high) < 2 * width;
    const f = near ? 0.08 : 1;
    this.low = Number.isFinite(this.low) ? this.low + f * (low - this.low) : low;
    this.high = Number.isFinite(this.high) ? this.high + f * (high - this.high) : high;
  }

  table(map, dark) {
    return ramp(this.quantity.power ? 'curvature' : this.quantity.cyclic ? 'directions' : this.centre !== undefined ? 'diverging' : map, dark);
  }

  /** Packed colour of one value. */
  colour(value, colours) {
    const u = (value - this.low) / (this.high - this.low);
    return colours[Math.max(0, Math.min(255, Math.round(255 * u))) || 0];
  }
}

/** The colours of a surface that is size times larger than its mesh: one for each corner, with their scale */
export function paintSurface({ curvature }, key, size, dark) {
  const { values, reach, beyond, even } = curvature[key], quantity = CURVATURES[key], unit = size ** -quantity.power;
  const scale = Object.assign(new ColourScale(), { quantity, centre: 0, low: -reach, high: reach }), table = scale.table(null, dark);
  const colours = Uint32Array.from(values, (x) => scale.colour(x, table));
  Object.assign(scale, { low: -reach * unit, high: reach * unit });
  return { quantity, scale, table, colours, beyond, everywhere: even ? values[0] * unit : null };
}
