// Owns the engine. The page sends commands and gets frames back.
//
// After each frame the worker waits until the page has drawn it, so the two can never drift apart and frames do not
// pile up.

import createWebSAMoS from '../engine/websamos.mjs';
import { hasRods, isFlat, isSurface } from './scene.js';
import { curvatures } from './surfaces.js';
import { Simulation } from './simulation.js';

const LONGEST_FRAME = 40;          // ms spent stepping before a frame is sent, whatever stepsPerFrame says
const PAIRS = { reach: 5, bins: 100, samples: 400, every: 200 };      // g(r): how far, how fine, around how many particles, ms between two samples

const { Engine } = await createWebSAMoS();
const simulation = new Simulation(Engine);
let running = false;
let waiting = false;               // a frame is on its way to the page
let scheduled = false;
let stepsPerFrame = 10;
let shown = { colour: 'type', directors: false, velocities: false, pairs: false, chosen: -1 };
let msPerStep = 0.1;
let systemNumber = 0;
let sentNumber = 0;
let start = null;                  // where the particles were when the measurement of displacements began
let pairs = null;

function mark() {
  start = { at: simulation.engine.unwrapped().slice(), time: simulation.engine.status().time };
}

function displacement() {
  const now = simulation.engine.unwrapped(), { at } = start;
  let sum = 0;
  for (let i = 0; i < now.length; i++) sum += (now[i] - at[i]) ** 2;
  return (3 * sum) / now.length;
}

/** Add one sample to the mean pair distribution, if it is due. */
function samplePairs(time) {
  const now = performance.now();
  if (pairs && (now - pairs.last < PAIRS.every || time === pairs.time)) return;
  const { engine, plan } = simulation, [lx, ly, lz] = plan.box, sample = engine.pairDistribution(PAIRS.reach, PAIRS.bins, PAIRS.samples);
  // The engine divides by the density in the box. On a surface or between walls the particles have less room.
  const factor = isSurface(simulation.scene) ? (simulation.scene.system.space === 'plane' ? 1 : plan.area / (lx * ly)) : plan.volume / (lx * ly * lz);
  pairs ??= { g: new Float32Array(PAIRS.bins), n: 0 };
  pairs.n = Math.min(100, pairs.n + 1);
  sample.forEach((x, b) => { pairs.g[b] += (x * factor - pairs.g[b]) / pairs.n; });
  pairs.last = now;
  pairs.time = time;
}

/** What stays the same as long as the system does */
function fixed(take) {
  const { engine, plan, scene } = simulation, radii = engine.radii().slice();
  const { box, periodic, wrap, scale, height, area, volume, size, N } = plan;
  return {
    space: scene.system.space, flat: isFlat(scene), wall: plan.wall ? { at: Float32Array.from(plan.wall.positions.flat()), radius: 0.5, edge: plan.radius + 1 } : null, box, periodic, wrap, scale, height, area, volume, size, N, radii, largest: radii.reduce((a, b) => Math.max(a, b)),
    lines: hasRods(scene) ? Float32Array.from(plan.particles, (p) => p.line) : null,             // the straight part of rods
    types: take(engine.types()), molecules: take(engine.molecules()), bonds: take(engine.bonds()),
    mesh: plan.unit && {
      positions: Float32Array.from(plan.unit.positions), normals: plan.unit.normals.slice(), triangles: Uint32Array.from(plan.unit.triangles),
      grid: plan.unit.grid && Float32Array.from(plan.unit.grid), curvature: curvatures(scene.system.space, plan.unit),
    },
  };
}

function particle(i) {
  const { engine, plan } = simulation, one = (name) => engine.values(name)[i], three = (list) => [...list.subarray(3 * i, 3 * i + 3)];
  return {
    id: i, r: three(engine.positions()), n: three(engine.directors()), type: engine.types()[i], radius: engine.radii()[i], line: plan.particles[i].line, chain: engine.molecules()[i],
    speed: one('speed'), force: one('force'), neighbours: one('neighbours'), cluster: one('cluster'),
  };
}

function sendFrame(extra = {}) {
  const { engine, plan } = simulation;
  if (!plan) return;
  const status = engine.status(), frame = { type: 'frame', system: systemNumber, running, status, ...extra }, transfer = [];
  const take = (view) => {
    const copy = view.slice();
    transfer.push(copy.buffer);
    return copy;
  };
  if (sentNumber !== systemNumber) {
    frame.fixed = fixed(take);
    sentNumber = systemNumber;
  }
  frame.positions = take(engine.positions());
  if (hasRods(simulation.scene) || shown.directors || ['direction', 'axis'].includes(shown.colour)) frame.directors = take(engine.directors());
  if (shown.velocities) frame.velocities = take(engine.velocities());
  if (['speed', 'force', 'neighbours', 'order', 'nematic', 'hexatic', 'cluster'].includes(shown.colour)) {
    frame.values = take(engine.values(shown.colour));
    frame.valuesOf = shown.colour;
  }
  frame.msd = displacement();
  frame.markedAt = start.time;
  if (shown.pairs) {
    samplePairs(status.time);
    frame.pairs = { g: pairs.g.slice(), reach: PAIRS.reach };
  }
  if (shown.chosen >= 0 && shown.chosen < plan.N) frame.particle = particle(shown.chosen);
  waiting = true;
  postMessage(frame, transfer);
}

function tick() {
  scheduled = false;
  if (!running || waiting) return;
  const n = Math.max(1, Math.min(stepsPerFrame, Math.floor(LONGEST_FRAME / msPerStep))), before = performance.now(), done = simulation.engine.run(n);
  if (done > 0) msPerStep = 0.8 * msPerStep + (0.2 * (performance.now() - before)) / done;
  if (done < n) {
    running = false;
    sendFrame({ stopped: simulation.engine.message() });
  } else if (simulation.finished()) {
    running = false;
    sendFrame({ finished: true });
  } else sendFrame();
}

function schedule() {
  if (scheduled || !running || waiting) return;
  scheduled = true;
  setTimeout(tick, 0);
}

const commands = {
  create(scene) {
    simulation.create(scene);              // if this fails, the system on screen stays
    ({ stepsPerFrame } = scene.dynamics);
    systemNumber++;
    running = false;
    pairs = null;
    mark();
  },
  settings(scene) {
    simulation.apply(scene);
    ({ stepsPerFrame } = scene.dynamics);
    pairs = null;
  },
  show(what) { shown = { ...shown, ...what }; },
  run() { running = true; },
  pause() { running = false; },
  step({ steps }) {
    running = false;
    if (simulation.engine.run(steps) < steps) throw new Error(simulation.engine.message());
  },
  mark,

  /** Everything pysamos needs to go on from here */
  state({ metadata }) {
    const { engine, plan } = simulation;
    return { json: engine.configuration(JSON.stringify(metadata)), calls: simulation.calls(), status: engine.status(), periodic: plan.periodic };
  },

  /** Everything about all particles, for a file */
  table() {
    const { engine, scene, plan } = simulation, N = engine.status().particles, table = { id: Array.from({ length: N }, (_, i) => i) };
    table.type = [...engine.types()];
    table.radius = [...engine.radii()];
    if (hasRods(scene)) table.length = plan.particles.map((p) => p.line + 2 * p.radius);      // with both round ends
    table.chain = [...engine.molecules()];
    for (const [name, list] of [['', 'positions'], ['unwrapped_', 'unwrapped'], ['n', 'directors'], ['v', 'velocities']]) {
      const values = engine[list]();
      'xyz'.split('').forEach((axis, k) => { table[name + axis] = Array.from({ length: N }, (_, i) => values[3 * i + k]); });
    }
    for (const name of ['speed', 'force', 'neighbours', 'order', 'nematic', ...(isSurface(scene) && !hasRods(scene) ? ['hexatic'] : []), 'cluster']) table[name] = [...engine.values(name)];
    return table;
  },
};

onmessage = ({ data }) => {
  if (data.type === 'drawn') {
    waiting = false;
    schedule();
    return;
  }
  const reply = { type: 'reply', id: data.id };
  try {
    reply.value = commands[data.type](data.payload ?? {});
  } catch (error) {
    reply.error = error.message || String(error);
  }
  sendFrame();                          // first, so the page has seen the result when the command is done
  postMessage(reply);
  schedule();
};

postMessage({ type: 'ready' });
