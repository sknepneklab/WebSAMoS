// The graphs of the page and the record of values behind them.

import { canTurn, minimises } from '../scene.js';
import { shownQuantity, unpack } from '../view/colour.js';
import { h } from './dom.js';
import { BarGraph, LineGraph } from './graph.js';

const MOST = 1200;                 // samples kept; beyond that every second one is dropped

/** Values against time, thinned out as a run gets long. */
export class History {
  constructor() { this.clear(); }

  clear() {
    this.every = 1;
    this.count = 0;
    this.rows = [];
  }

  add(row) {
    const last = this.rows.at(-1);
    if (last && row.time <= last.time) {                 // paused, or a setting changed at the same instant
      if (row.time === last.time) this.rows[this.rows.length - 1] = row;
      return;
    }
    if (this.count++ % this.every) return;
    this.rows.push(row);
    if (this.rows.length < MOST) return;
    this.rows = this.rows.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  column(name, from = -Infinity) {
    const x = [], y = [];
    for (const row of this.rows)
      if (row.time >= from) {
        x.push(row.time);
        y.push(row[name]);
      }
    return { x, y };
  }
}

/** Names of runs without the settings that all of them share. */
function shortNames(names) {
  const parts = names.map((name) => name.split(', '));
  return parts.map((own, i) => own.filter((part) => !parts.every((other) => other.includes(part))).join(', ') || names[i]);
}

/** The names of the lines, for a graph that has several. */
export const graphKey = (spec) => spec.key && h('div', { class: 'graph__key' }, ...spec.key.map((name) => h('span', {}, h('i'), name)));

/** A graph of one column of the history. */
const course = (label, column, yLabel, options = {}, more = {}) => ({
  label, ...more,
  make: () => new LineGraph(`${label} against time`, { xLabel: 'time', yLabel, xName: 'time', yName: yLabel, ...options }),
  fill: (graph, app) => graph.set([app.history.column(column)]),
});
// On these surfaces particles can go round the origin in any direction.
const round = ({ system }) => ['sphere', 'ellipsoid', 'torus', 'cylinder', 'hourglass', 'peanut'].includes(system.space);
const inertia = ({ dynamics }) => dynamics.integrator === 'nvt';

// needs: a condition on the scene without which the graph says nothing
export const GRAPHS = {
  polar: course('Polar order', 'polar', '|⟨n⟩|', { least: 0.1 }, { needs: canTurn }),
  nematic: course('Nematic order', 'nematic', 'S', { least: 0.1 }, { needs: canTurn }),
  rotation: course('Rotation as one', 'rotation', 'rotation', { least: 0.1 }, { needs: (scene) => round(scene) && !minimises(scene) }),
  cluster: course('Largest cluster', 'cluster', 'share of all particles', { least: 0.05 }),
  msd: {
    label: 'Displacement', needs: (scene) => !minimises(scene),
    make: () => new LineGraph('Mean-square displacement of particles against time since the start of the measurement', {
      xLabel: 'time since start of measurement', yLabel: '⟨Δr²⟩', xName: 'elapsed', yName: 'squared diameters', log: true,
    }),
    fill: (graph, app) => {
      const start = app.frame?.markedAt ?? 0, { x, y } = app.history.column('msd', start);
      const names = shortNames([...app.pastRuns.map((run) => run.name), app.measured]);
      graph.set([...app.pastRuns.map((run, i) => ({ ...run, name: names[i], past: true })), { x: x.map((t) => t - start), y, name: app.pastRuns.length ? names.at(-1) : undefined }]);
    },
  },
  energy: course('Energy per particle', 'energy', 'energy per particle', { least: 1e-5 }),
  temperature: {
    ...course('Temperature', 'temperature', 'kinetic temperature', { least: 0.01 }, { needs: inertia }),
    fill: (graph, app) => {
      const T = app.scene.dynamics.temperature;
      graph.set([app.history.column('temperature')], { reference: app.scene.dynamics.gamma > 0 ? { value: T, name: `thermostat ${T}` } : undefined });
    },
  },
  force: {
    label: 'Forces that are left', key: ['typical (r.m.s.)', 'largest'], needs: minimises,
    make: () => new LineGraph('Forces against time', { xLabel: 'steps · Δt', yLabel: 'force', xName: 'time', yName: 'typical', log: true }),
    fill: (graph, app) => graph.set([['maxForce', 'largest', 1], ['meanForce', 'typical (r.m.s.)', 0]].map(([column, label, tone]) => ({ ...app.history.column(column), label, tone }))),
  },
  pairs: {
    label: 'Pair distribution', pairs: true,
    make: () => new LineGraph('Pair distribution function', { xLabel: 'distance', yLabel: 'g(r)', xName: 'distance', yName: 'g(r)', least: 1, reference: { value: 1, name: '' }, wait: 'Measuring …' }),
    fill: (graph, app) => {
      const { pairs } = app.frame ?? {};
      if (!pairs) return graph.set([]);
      graph.set([{ x: Array.from(pairs.g, (_, i) => ((i + 0.5) * pairs.reach) / pairs.g.length), y: [...pairs.g] }]);
    },
  },
};
export const graphsFor = (scene) => Object.entries(GRAPHS).filter(([, spec]) => !spec.needs || spec.needs(scene));

export function histogram(app) {
  const graph = new BarGraph('Distribution over particles', {});
  graph.fill = () => {
    const { viewer } = app, quantity = shownQuantity(app.scene), all = viewer.frame && viewer.values();
    if (!all || !viewer.table) return graph.set([]);
    const values = all.filter(Number.isFinite), { scale, table } = viewer;
    if (!values.length) return graph.set([]);
    let low = values.reduce((a, b) => Math.min(a, b)), high = values.reduce((a, b) => Math.max(a, b)), n = 16;
    const discrete = app.scene.view.colour === 'neighbours';
    if (discrete) {
      [low, high] = [low - 0.5, high + 0.5];
      n = high - low;
    } else if (quantity.cyclic) [low, high, n] = [-180, 180, 18];
    else if (quantity.range) [low, high] = quantity.range;
    else if (high - low < 1e-6 * Math.max(1e-6, Math.abs(high))) [low, high] = [low - Math.max(1e-6, 0.01 * Math.abs(low)), high + Math.max(1e-6, 0.01 * Math.abs(high))];
    const bars = Array.from({ length: n }, (_, i) => {
      const from = low + (i * (high - low)) / n, to = low + ((i + 1) * (high - low)) / n;
      return { from, to, count: 0, colour: unpack(scale.colour((from + to) / 2, table)) };
    });
    for (const v of values) bars[Math.max(0, Math.min(n - 1, Math.floor(((v - low) / (high - low)) * n)))].count++;
    if (quantity.half) for (const bar of bars) [bar.from, bar.to] = [bar.from / 2, bar.to / 2];          // back from the doubled angle
    graph.set(bars, { xLabel: quantity.label.toLowerCase() + (quantity.unit ? ` (${quantity.unit})` : ''), discrete });
  };
  return graph;
}
