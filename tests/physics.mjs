// The physics against results that are known exactly.
//
//   node tests/physics.mjs [words in the names of the tests to run]

import { Engine, advance, check, close, dot, mean, rows, runTests, scene, simulate } from './common.mjs';
import { turning } from '../docs/js/model.js';
import { Random } from '../docs/js/random.js';
import { backToFront, middles } from '../docs/js/view/order.js';
import { SPACES } from '../docs/js/scene.js';
import { SURFACES, curvatureAt, curvatures, gradient, pointOn, project, unitSurface } from '../docs/js/surfaces.js';
import { paintSurface } from '../docs/js/view/colour.js';

const alone = { forces: { pair: 'none' } };                      // particles that do not feel each other
/**
 * The Vicsek model without any code of SAMoS, for units of the range: mean order in `steps` steps after `settle` of them.
 * The paper of 1995 moves particles with their old direction and then turns them (late = false). SAMoS moves them with the new one.
 */
function vicsek({ N, L, v, eta, settle, steps, late, random }) {
  const x = new Float64Array(N).map(() => L * random()), y = x.map(() => L * random()), a = x.map(() => 2 * Math.PI * random()), n = Math.floor(L), order = [];
  const at = (u) => Math.min(n - 1, Math.floor((u / L) * n)), wrap = (d) => d - L * Math.round(d / L);
  for (let t = 0; t < settle + steps; t++) {
    const cells = Array.from({ length: n * n }, () => []), next = new Float64Array(N);
    for (let i = 0; i < N; i++) cells[at(x[i]) * n + at(y[i])].push(i);
    for (let i = 0; i < N; i++) {
      let p = 0, q = 0;
      for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) for (const j of cells[((at(x[i]) + k + n) % n) * n + ((at(y[i]) + l + n) % n)])
        if (wrap(x[j] - x[i]) ** 2 + wrap(y[j] - y[i]) ** 2 <= 1) { p += Math.cos(a[j]); q += Math.sin(a[j]); }
      next[i] = Math.atan2(q, p) + eta * (random() - 0.5);              // the noise of the paper: evenly from an interval of the width eta
    }
    const way = late ? next : a.slice();
    for (let i = 0; i < N; i++) { x[i] = (x[i] + v * Math.cos(way[i]) + L) % L; y[i] = (y[i] + v * Math.sin(way[i]) + L) % L; }
    a.set(next);
    if (t >= settle) order.push(Math.hypot(mean(a.map(Math.cos)), mean(a.map(Math.sin))));
  }
  return mean(order);
}

const { exp, sqrt, cos, sin, atan, tan, PI, hypot, abs } = Math;

/** Mean square displacement of a particle with speed v that forgets its direction at the given rate, in d dimensions */
const persistent = (v, rate, D, d) => (t) => 2 * d * D * t + 2 * (v / rate) ** 2 * (rate * t - 1 + exp(-rate * t));

function displacements(name, parts, theory, memory) {
  const N = parts.system.particles, s = simulate(parts), start = s.engine.unwrapped().slice(), n0 = rows(s.engine.directors().slice()), { dt } = parts.dynamics;
  for (const t of [0.5, 2, 8]) {
    advance(s, Math.round(t / dt) - s.engine.status().steps);
    const squares = rows(s.engine.unwrapped()).map((p, i) => (p[0] - start[3 * i]) ** 2 + (p[1] - start[3 * i + 1]) ** 2 + (p[2] - start[3 * i + 2]) ** 2);
    const m = mean(squares), error = sqrt(mean(squares.map((x) => (x - m) ** 2)) / N);
    close(`${name}: mean square displacement at t = ${t}`, m, theory(t), 4 * error);
    if (memory) close(`${name}: memory of the direction at t = ${t}`, mean(rows(s.engine.directors()).map((n, i) => dot(n, n0[i]))), memory(t), 4 / sqrt(2 * N));
  }
}

// The curvatures [K, H] of the surfaces at size 1 from textbook formulas
/** z = h(x, y), seen from above; d: the derivatives hx, hy, hxx, hxy, hyy */
const graph = (d) => (s, p) => {
  const [a, b, aa, ab, bb] = d(s, p), w = 1 + a * a + b * b;
  return [(aa * bb - ab * ab) / (w * w), -((1 + b * b) * aa - 2 * a * b * ab + (1 + a * a) * bb) / (2 * w ** 1.5)];
};
/** A curve turned around an axis; d: the distance r from the axis, r' and r'' */
const turned = (d) => (s, p) => {
  const [r, a, aa] = d(s, p), w = 1 + a * a;
  return [-aa / (r * w * w), (1 / (r * sqrt(w)) - aa / w ** 1.5) / 2];
};
const KNOWN = {
  sphere: () => [1, 1],
  cylinder: () => [0, 0.5],
  ellipsoid({ axisY: b, axisZ: c }, [x, y, z]) {
    const w = x * x + (y * y) / b ** 4 + (z * z) / c ** 4;
    return [1 / (b * c * w) ** 2, (1 + b * b + c * c - x * x - y * y - z * z) / (2 * (b * c) ** 2 * w ** 1.5)];
  },
  torus({ tube: a }, [x, y]) { const out = Math.hypot(x, y); return [(out - 1) / (a * a * out), (2 * out - 1) / (2 * a * out)]; },
  saddle: graph(({ bend }, [x, y]) => [bend * x, -bend * y, bend, 0, -bend]),
  bump: graph(({ width: w }, [x, y, z]) => [(-x * z) / w ** 2, (-y * z) / w ** 2, z * (x * x / w ** 4 - 1 / w ** 2), (x * y * z) / w ** 4, z * (y * y / w ** 4 - 1 / w ** 2)]),
  hourglass: turned(({ waist, waists, length }, [, , z]) => { const k = (2 * PI * waists) / length; return [1 + waist * sin(k * z), waist * k * cos(k * z), -waist * k * k * sin(k * z)]; }),
  peanut: turned(({ neck: b }, [x]) => {                              // from the square of r and its derivatives
    const w = sqrt(4 * x * x + b ** 4), r = sqrt(w - 1 - x * x), a = (4 * x) / w - 2 * x, aa = 4 / w - (16 * x * x) / w ** 3 - 2;
    return [r, a / (2 * r), aa / (2 * r) - (a * a) / (4 * r ** 3)];
  }),
};
/** The same from how the normal turns between points close by, which needs no second derivatives */
function fromNormals(g, p) {
  const h = 1e-3, normal = (q) => { const d = gradient(g, q), l = Math.hypot(...d); return d.map((x) => x / l); };
  const n = normal(p), other = Math.abs(n[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0], along = dot(other, n), t = other.map((x, k) => x - along * n[k]), l = Math.hypot(...t), one = t.map((x) => x / l);
  const both = [one, [n[1] * one[2] - n[2] * one[1], n[2] * one[0] - n[0] * one[2], n[0] * one[1] - n[1] * one[0]]];
  const S = both.map((e) => {
    const [q, r] = [1, -1].map((s) => project(g, p.map((x, k) => x + s * h * e[k]))), [m, o] = [normal(q), normal(r)];
    return both.map((f) => dot(m.map((x, k) => x - o[k]), f) / (2 * h));
  });
  return [S[0][0] * S[1][1] - S[0][1] * S[1][0], (S[0][0] + S[1][1]) / 2];
}

const N = 6000;
const tests = {
  'curvature of every surface'() {
    const usual = scene({}).system, random = new Random(21);
    const forms = [
      ...Object.keys(SURFACES).map((name) => [name, {}]), ['ellipsoid', { axisY: 0.4, axisZ: 3 }], ['torus', { tube: 0.8 }], ['saddle', { bend: 1.8 }],
      ['hourglass', { waist: 0.8, waists: 3, length: 6 }], ['bump', { height: 0.8, width: 0.17 }], ['peanut', { neck: 1.02 }], ['peanut', { neck: 2 }],
    ];
    // The integral of K over a surface without a rim is 2 pi times its Euler number. The gyroid has -8 in a cubic box.
    const euler = { sphere: 2, ellipsoid: 2, peanut: 2, torus: 0, cylinder: 0, hourglass: 0, bump: 0, gyroid: -8 };
    for (const [name, more] of forms) {
      const shape = { ...usual, ...more }, unit = unitSurface(name, shape), side = SURFACES[name].open ? -1 : 1, label = `${name} ${JSON.stringify(more)}`;
      let formula = 0, turning = 0;
      for (let i = 0; i < 400; i++) {
        const p = pointOn(unit, random), { gauss, mean: half } = curvatureAt(unit.value, p), size = Math.max(Math.abs(gauss), half * half, 0.01);        // the square of a typical curvature here
        const off = ([K, H]) => Math.max(Math.abs(gauss - K) / size, Math.abs(half - H) / sqrt(size));
        if (KNOWN[name] && !(name === 'peanut' && Math.hypot(p[1], p[2]) < 0.05)) { const [K, H] = KNOWN[name](shape, p); formula = Math.max(formula, off([K, side * H])); }
        turning = Math.max(turning, off(fromNormals(unit.value, p)));
      }
      if (KNOWN[name]) check(`${label}: as in the textbook, to ${formula.toExponential(1)}`, formula < 1e-4);
      check(`${label}: as the normal turns, to ${turning.toExponential(1)}`, turning < 2e-3);
      const { gauss, mean: half } = curvatures(name, unit), corner = new Float64Array(gauss.values.length);
      unit.triangles.forEach((i, t) => { const k = Math.floor(t / 3); corner[i] += (unit.sums[k] - (k ? unit.sums[k - 1] : 0)) / 3; });
      const total = gauss.values.reduce((sum, K, i) => sum + K * corner[i], 0) / (2 * PI);
      if (name in euler) close(`${label}: integral of K / 2 pi`, total, euler[name], more.waists ? 0.2 : 0.03);       // the triangles are too coarse for narrow waists: with half their size it is -0.04, with a quarter -0.01
      for (const [key, one] of [['K', gauss], ['H', half]]) check(`${label}: the scale of ${key} is ${one.reach.toPrecision(3)}, and the largest value ${one.most.toPrecision(3)}`, one.reach > 0 && one.beyond === one.most > 1.001 * one.reach);
      const flat = [gauss, half].map((one) => one.even).join();
      check(`${label}: ${flat} for "the same everywhere"`, flat === (['sphere', 'cylinder'].includes(name) ? 'true,true' : 'false,false'));
    }
    // Colours and numbers on the page
    const unit = unitSurface('torus', usual), mesh = { curvature: curvatures('torus', unit) }, { colours, table, scale } = paintSurface(mesh, 'gauss', 10, false), K = mesh.curvature.gauss.values;
    const lowest = K.indexOf(K.reduce((a, b) => Math.min(a, b))), highest = K.indexOf(K.reduce((a, b) => Math.max(a, b)));
    close('a torus ten times larger: end of the scale', scale.low, -1 / (100 * usual.tube * (1 - usual.tube)), 1e-6);
    check('the inside of the torus has the first colour, and the outside one of the second half', colours[lowest] === table[0] && table.indexOf(colours[highest]) > 150);
    const sphere = paintSurface({ curvature: curvatures('sphere', unitSurface('sphere', usual)) }, 'mean', 20, true);
    close('a sphere of radius 20: mean curvature', sphere.everywhere, 0.05, 1e-6);
  },
  'triangles from back to front'() {                               // not physics, but it needs no browser either
    const random = new Random(9), shape = scene({}).system, corner = (list, t) => list.slice(3 * t, 3 * t + 3).join();
    let slowest = 0;
    for (const name of Object.keys(SURFACES)) {
      const mesh = unitSurface(name, shape), triangles = Uint32Array.from(mesh.triangles), n = triangles.length / 3, m = middles(mesh), all = Array.from({ length: n }, (_, t) => corner(triangles, t)).sort().join(';');
      let worst = 0, complete = true;
      for (let k = 0; k < 6; k++) {
        const z = 2 * random.next() - 1, phi = 2 * PI * random.next(), view = [sqrt(1 - z * z) * cos(phi), sqrt(1 - z * z) * sin(phi), z], start = performance.now(), sorted = backToFront(triangles, m, view);
        slowest = Math.max(slowest, performance.now() - start);
        complete &&= Array.from({ length: n }, (_, t) => corner(sorted, t)).sort().join(';') === all;
        let last = -Infinity;
        for (let t = 0; t < n; t++) {
          const depth = [0, 1, 2].reduce((sum, c) => sum + dot(view, mesh.positions.slice(3 * sorted[3 * t + c], 3 * sorted[3 * t + c] + 3)), 0) / 3;
          worst = Math.max(worst, last - depth);
          last = Math.max(last, depth);
        }
      }
      check(`${name}: all ${n} triangles are there once`, complete);
      check(`${name}: none is more than 1/10000 behind one that was drawn before (${worst.toExponential(1)})`, worst < 1e-4);
    }
    console.log(`           (slowest: ${slowest.toFixed(1)} ms)`);
  },
  'vicsek model against a program without SAMoS'() {
    const random = new Random(5), N = 400, L = 14;                    // a density of about 2 for each square of the range
    for (const eta of [0.1, 0.3, 0.4, 0.5, 0.7]) {
      const other = (late) => vicsek({ N, L, v: 0.5, eta: 2 * PI * eta, settle: 300, steps: 6000, late, random: () => random.next() }), same = other(true), paper = other(false);
      const s = simulate({ ...alone, system: { particles: N, packing: (N * PI) / 4 / (2 * L) ** 2 }, alignment: { range: 2 }, dynamics: { integrator: 'vicsek', dt: 1, speed: 1, noise: eta } }), order = [];
      advance(s, 300);
      for (let i = 0; i < 6000; i++) { advance(s, 2); order.push(s.engine.status().polar); }
      close(`mean order for η = ${eta}`, mean(order), same, [0.4, 0.5].includes(eta) ? 0.04 : 0.01);
      console.log(`           (${paper.toFixed(3)} if particles move with their old direction, as in the paper of 1995)`);
    }
  },
  'free polar particles in the plane'() {
    displacements('active', { ...alone, system: { particles: N, packing: 0.3 }, activity: { force: 2, Dr: 0.5 }, dynamics: { dt: 0.005, temperature: 0.1, mobility: 1.5 } },
      persistent(3, 0.5, 0.15, 2), (t) => exp(-0.5 * t));
  },
  'free polar particles in space'() {
    displacements('active', { ...alone, system: { space: 'bulk', particles: N, packing: 0.1 }, activity: { force: 2, Dr: 0.25 }, dynamics: { dt: 0.005, temperature: 0.1, mobility: 1.5 } },
      persistent(3, 0.5, 0.15, 3), (t) => exp(-0.5 * t));
  },
  'free nematic particles in the plane'() {                       // every reversal turns the direction by 180 degrees
    displacements('nematic', { ...alone, system: { particles: N, packing: 0.3 }, activity: { force: 2, Dr: 0.2, kind: 'nematic', tau: 2 }, dynamics: { dt: 0.005 } },
      persistent(2, 0.2 + 2 / 2, 0, 2), (t) => exp(-1.2 * t));
  },
  'free nematic particles in space'() {
    displacements('nematic', { ...alone, system: { space: 'bulk', particles: N, packing: 0.1 }, activity: { force: 2, Dr: 0.1, kind: 'nematic', tau: 2 }, dynamics: { dt: 0.005 } },
      persistent(2, 0.2 + 2 / 2, 0, 3), (t) => exp(-1.2 * t));
  },

  'diffusion on a sphere'() {
    const s = simulate({ ...alone, system: { space: 'sphere', particles: 3000, packing: 0.9 }, activity: { force: 0 }, dynamics: { dt: 0.02, temperature: 1 } });
    const R = s.plan.scale, start = rows(s.engine.positions().slice());
    for (const share of [0.25, 0.5, 1]) {
      const t = (share * R * R) / 2, steps = Math.round(t / 0.02);
      advance(s, steps - s.engine.status().steps);
      close(`mean of r(t)·r(0)/R² after ${share} relaxation times`, mean(rows(s.engine.positions()).map((p, i) => dot(p, start[i]))) / (R * R), exp((-2 * steps * 0.02) / (R * R)), 4 / sqrt(3 * 3000));
    }
  },
  'even spread over a torus'() {                                  // diffusion must not collect particles inside or outside
    for (const integrator of ['brownian', 'nvt']) {
      const s = simulate({ ...alone, system: { space: 'torus', particles: 4000, packing: 0.9, tube: 0.6 }, activity: { force: 0 }, dynamics: { integrator, dt: 0.02, temperature: 1, gamma: 1 } });
      const { c, a } = s.plan.constraint[1], values = [];
      for (let i = 0; i < 12; i++) {
        advance(s, 1000);
        values.push(mean(rows(s.engine.positions()).map((p) => (hypot(p[0], p[1]) - c) / a)));
      }
      close(`${integrator}: mean of cos v on the torus`, mean(values), 0.6 / 2, 0.012);
    }
  },
  'directors on a cylinder and a sphere'() {
    // On a cylinder a free particle that does not turn moves along a helix; the direction keeps its angle with the axis.
    const s = simulate({ ...alone, system: { space: 'cylinder', particles: 200, packing: 0.3 }, activity: { force: 2, Dr: 0 }, dynamics: { dt: 0.001 } });
    const before = rows(s.engine.directors().slice()), z0 = rows(s.engine.unwrapped().slice());
    advance(s, 5000);
    const after = rows(s.engine.directors()).map((n) => n[2]), z = rows(s.engine.unwrapped());
    close('largest change of the angle with the axis', Math.max(...after.map((x, i) => abs(x - before[i][2]))), 0, 3e-4);              // an error of first order in the time step
    close('largest error of the motion along the axis', Math.max(...z.map((p, i) => abs(p[2] - z0[i][2] - 10 * before[i][2]))), 0, 3e-3);
    // On a sphere it stays on a great circle.
    const b = simulate({ ...alone, system: { space: 'sphere', particles: 200, packing: 0.3 }, activity: { force: 2, Dr: 0 }, dynamics: { dt: 0.001 } });
    const p = rows(b.engine.positions().slice()), n = rows(b.engine.directors().slice()), R = b.plan.scale;
    advance(b, 5000);
    const angle = 10 / R, expected = p.map((x, i) => x.map((v, k) => v * cos(angle) + R * n[i][k] * sin(angle)));
    close('largest distance from the great circle', Math.max(...rows(b.engine.positions()).map((x, i) => hypot(...x.map((v, k) => v - expected[i][k])))), 0, 2e-3);
  },

  'temperature and memory of the velocity with inertia'() {
    const s = simulate({ system: { particles: 2000, packing: 0.4 }, forces: { pair: 'lj', epsilon: 1 }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.005, temperature: 0.8, gamma: 2 } });
    advance(s, 2000);
    const list = [];
    for (let i = 0; i < 60; i++) { advance(s, 100); list.push(s.engine.status().temperature); }
    close('temperature of a Lennard-Jones fluid', mean(list), 0.8, 0.012);
    const f = simulate({ ...alone, system: { space: 'bulk', particles: N, packing: 0.1 }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.01, temperature: 0.8, gamma: 2 } });
    close('temperature at the start', f.engine.status().temperature, 0.8, 4 * 0.8 * sqrt(2 / (3 * N)));
    const v = rows(f.engine.velocities().slice());
    advance(f, 50);
    close('v(t)·v(0) after a time of 1/γ', mean(rows(f.engine.velocities()).map((u, i) => dot(u, v[i]))) / 2.4, exp(-1), 4 / sqrt(3 * N));
    for (const space of ['sphere', 'torus', 'saddle']) {
      const c = simulate({ system: { space, particles: 1500, packing: 0.4 }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.005, temperature: 0.5, gamma: 2 } }), all = [];
      advance(c, 1000);
      for (let i = 0; i < 40; i++) { advance(c, 100); all.push(c.engine.status().temperature); }
      close(`temperature on a ${space}`, mean(all), 0.5, 0.01);
    }
  },
  'energy without friction'() {                                  // velocity Verlet: the error shrinks with the square of the time step
    const drift = (dt) => {
      const s = simulate({ system: { particles: 900, packing: 0.4 }, forces: { pair: 'wca' }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt, temperature: 1, gamma: 0 } });
      const energy = () => { const x = s.engine.status(); return x.energy / x.particles + x.temperature; }, list = [];
      advance(s, Math.round(1 / dt));
      for (let i = 0; i < 100; i++) { advance(s, Math.round(0.05 / dt)); list.push(energy()); }
      return sqrt(mean(list.map((x) => (x - mean(list)) ** 2)));
    };
    const coarse = drift(0.004), fine = drift(0.002);
    console.log(`    fluctuation of the energy per particle: ${coarse.toExponential(2)} and ${fine.toExponential(2)}`);
    check('it is small', coarse < 2e-3);
    check('half the time step gives about a quarter', coarse / fine > 2.5 && coarse / fine < 6.5);
  },
  'FIRE finds minima'() {
    const s = simulate({ system: { particles: 600, packing: 0.95, spread: 0.2 }, activity: { force: 0 }, dynamics: { integrator: 'fire', dt: 0.02 } }), before = s.engine.status().energy;
    advance(s, 8000);
    const { energy, maxForce } = s.engine.status();
    check(`the energy goes down, from ${before.toPrecision(4)} to ${energy.toPrecision(4)}`, energy < before && energy > 0);
    close('largest force on a particle', maxForce, 0, 1e-6);
    const d = simulate({ system: { particles: 2, packing: 0.01 }, forces: { pair: 'lj', cutoff: 5 }, activity: { force: 0 }, dynamics: { integrator: 'fire', dt: 0.005 } });
    const c = JSON.parse(d.engine.configuration('{}'));
    c.particles[0].r = [0, 0, 0]; c.particles[1].r = [1.4, 0, 0];
    d.engine.create(JSON.stringify(c)); d.engine.setup(d.calls(), 0.005);
    advance(d, 3000);
    close('distance in a Lennard-Jones pair', d.engine.status().closest, 2 ** (1 / 6), 1e-5);
    close('its energy', d.engine.status().energy, -1 - 4 * (5 ** -12 - 5 ** -6), 1e-6);
    for (const space of ['sphere', 'ellipsoid', 'torus', 'gyroid']) {
      const c = simulate({ system: { space, particles: 400, packing: 0.95, spread: 0.2 }, activity: { force: 0 }, dynamics: { integrator: 'fire', dt: 0.02 } });
      advance(c, 10000);
      close(`largest force on a ${space}`, c.engine.status().maxForce, 0, 5e-5);     // SAMoS keeps particles on most surfaces to within 1e-6
    }
    // On a large sphere, where the repulsion that SAMoS adds at short distance does not matter
    const b = simulate({ system: { space: 'sphere', particles: 12, packing: 0.005 }, forces: { pair: 'none', coulomb: 1 }, activity: { force: 0 }, dynamics: { integrator: 'fire', dt: 0.02 } });
    advance(b, 20000);
    close('energy of 12 charges on a sphere, times its radius (Thomson)', b.engine.status().energy * b.plan.scale, 49.165253, 1e-4);
  },

  'height under gravity'() {
    const g = 0.5, T = 1, s = simulate({ ...alone, system: { space: 'slab', particles: 1500, packing: 0.1, thickness: 0.3 }, forces: { pair: 'none', gravity: g }, activity: { force: 0 }, dynamics: { dt: 0.002, temperature: T } });
    const h = s.plan.height, list = [];
    advance(s, Math.round((1.5 * h * h) / 0.002));
    for (let i = 0; i < 50; i++) { advance(s, 500); list.push(mean(rows(s.engine.positions()).map((p) => p[2] + h / 2))); }
    close('mean height', mean(list), T / g - h / (exp((g * h) / T) - 1), 0.03);
  },
  'alignment of two particles'() {
    for (const [kind, relative] of [['polar', (a, t) => 2 * atan(tan(a / 2) * exp(-2 * 0.7 * t))], ['nematic', (a, t) => atan(tan(a) * exp(-4 * 0.7 * t))]]) {
      const s = simulate({ system: { particles: 2, packing: 0.02 }, activity: { force: 0, Dr: 0 }, alignment: { pair: kind, J: 0.7, range: 1.5 }, dynamics: { dt: 0.0005 } }), c = JSON.parse(s.engine.configuration('{}'));
      c.particles[0].r = [0, 0, 0]; c.particles[1].r = [1.2, 0, 0];
      c.particles[0].n = [1, 0, 0]; c.particles[1].n = [cos(1.2), sin(1.2), 0];
      s.engine.create(JSON.stringify(c)); s.engine.setup(s.calls(), 0.0005);
      advance(s, 1000);
      const [a, b] = rows(s.engine.directors());
      close(`${kind}: angle between them after a time of 0.5`, Math.acos(dot(a, b)), relative(1.2, 0.5), 1e-3);
    }
  },
  'alignment with the own velocity'() {                          // on a cylinder everything falls down, and the directors follow
    const tau = 0.8, v = 1.5, steps = 1000, t = steps * 0.0005;
    for (const [self, normalise, after] of [
      ['polar', true, (a) => 2 * atan(tan(a / 2) * exp(-t / tau))],
      ['polar', false, (a) => 2 * atan(tan(a / 2) * exp((-v * t) / tau))],
      ['nematic', true, (a) => atan(tan(a) * exp((-v * t) / tau))],
      ['nematic', false, (a) => atan(tan(a) * exp((-v * v * t) / tau))],
    ]) {
      const s = simulate({ system: { space: 'cylinder', particles: 100, packing: 0.05 }, forces: { pair: 'none', gravity: v }, activity: { force: 0, Dr: 0 }, alignment: { self, tau, normalise }, dynamics: { dt: 0.0005 } });
      const start = rows(s.engine.directors().slice());
      advance(s, steps);
      const wrong = rows(s.engine.directors()).map((n, i) => {
        const a = Math.acos(-start[i][2]), b = self === 'nematic' && a > PI / 2 ? PI - after(PI - a) : after(a);
        return abs(-n[2] - cos(b));
      });
      close(`${self}${normalise ? ', normalised' : ''}: largest error`, Math.max(...wrong), 0, 2e-3);
    }
  },
  'chains without repulsion'() {
    // Chains can start across the boundary, so bonds are followed one by one.
    const bond = (s, p, k) => p[k + 1].map((x, j) => { const d = x - p[k][j], l = s.plan.box[j]; return d - l * Math.round(d / l); });
    const s = simulate({ system: { particles: 2400, packing: 0.3 }, chains: { length: 6, stiffness: 400, bending: 0, tangent: false }, forces: { pair: 'none' }, activity: { force: 0 }, dynamics: { dt: 0.0005, temperature: 1 } }), ends = [], bonds = [];
    advance(s, 20000);
    for (let i = 0; i < 30; i++) {
      advance(s, 1500);
      const p = rows(s.engine.positions());
      for (let c = 0; c < p.length; c += 6) {
        const all = [0, 1, 2, 3, 4].map((k) => bond(s, p, c + k)), end = [0, 1, 2].map((j) => all.reduce((sum, b) => sum + b[j], 0));
        ends.push(dot(end, end));
        bonds.push(...all.map((b) => dot(b, b)));
      }
    }
    close('squared distance of the ends, in squared bonds', mean(ends) / mean(bonds), 5, 0.15);
    close('mean squared bond', mean(bonds), 1 + 3 / 400, 0.004);
    const w = simulate({ system: { particles: 2400, packing: 0.3 }, chains: { length: 6, stiffness: 400, bending: 4, tangent: false }, forces: { pair: 'none' }, activity: { force: 0 }, dynamics: { dt: 0.0005, temperature: 1 } }), angles = [];
    advance(w, 10000);
    for (let i = 0; i < 20; i++) {
      advance(w, 1000);
      const p = rows(w.engine.positions());
      for (let k = 0; k < p.length; k++) if (k % 6 < 4) {
        const a = bond(w, p, k), b = bond(w, p, k + 1);
        angles.push(dot(a, b) / sqrt(dot(a, a) * dot(b, b)));
      }
    }
    // Mean of cos θ with the weight exp(4 cos θ) for an angle in the plane
    let top = 0, all = 0;
    for (let x = 0; x < PI; x += 1e-3) { top += cos(x) * exp(4 * cos(x)); all += exp(4 * cos(x)); }
    close('mean cosine of the angle in a stiff chain', mean(angles), top / all, 0.006);
  },
  'rods in equilibrium'() {
    // If rods turn and move with the noise that belongs to the temperature, the mean energy is that of a Monte Carlo simulation. This one
    // shares nothing with the engine, not even how it finds the distance of two rods. The engine goes on from its last state.
    const length = 5, k = 10, T = 0.5, mobility = 1.5, n = 300, Dr = T * turning({ rods: { length }, dynamics: { integrator: 'brownian', mobility } });
    const s = simulate({ system: { particles: n, packing: 0.3 }, rods: { length }, forces: { pair: 'soft', k }, activity: { force: 0, Dr }, dynamics: { dt: 0.0005, temperature: T, mobility } });
    const [L] = s.plan.box, l = (length - 1) / 2, random = new Random(3), wrap = (x) => x - L * Math.round(x / L);
    const state = rows(s.engine.positions()).map(([x, y]) => ({ x, y, a: 2 * PI * random.next() })), exact = [], found = [];
    const toEnd = (x, y, u, v) => { const t = Math.max(-l, Math.min(l, x * u + y * v)); return hypot(x - t * u, y - t * v); };
    const energy = (p, q) => {
      const x = wrap(q.x - p.x), y = wrap(q.y - p.y);
      if (x * x + y * y >= length ** 2) return 0;
      const [u, v, a, b] = [cos(p.a), sin(p.a), cos(q.a), sin(q.a)], det = u * b - v * a;
      if (abs(x * b - y * a) <= l * abs(det) && abs(x * v - y * u) <= l * abs(det)) return k / 2;                   // they cross
      const r = Math.min(toEnd(x + l * a, y + l * b, u, v), toEnd(x - l * a, y - l * b, u, v), toEnd(l * u - x, l * v - y, a, b), toEnd(-l * u - x, -l * v - y, a, b));      // or an end is closest
      return r < 1 ? (k / 2) * (1 - r) ** 2 : 0;
    };
    const of = (p, i) => state.reduce((sum, q, j) => (j === i ? sum : sum + energy(p, q)), 0), total = () => state.reduce((sum, p, i) => sum + of(p, i), 0) / 2;
    for (let sweep = 0; sweep < 5000; sweep++) {
      for (let i = 0; i < n; i++) {
        const p = state[i], q = { x: p.x + random.between(-0.7, 0.7), y: p.y + random.between(-0.7, 0.7), a: p.a + random.between(-0.4, 0.4) };
        if (random.next() < exp((of(p, i) - of(q, i)) / T)) state[i] = q;
      }
      if (sweep >= 1000 && sweep % 5 === 0) exact.push(total() / n);
    }
    const start = JSON.parse(s.engine.configuration('{}')), engine = new Engine();
    start.particles.forEach((p, i) => { const { x, y, a } = state[i]; Object.assign(p, { r: [wrap(x), wrap(y), 0], n: [cos(a), sin(a), 0] }); });
    const problem = engine.create(JSON.stringify(start)) || engine.setup(s.calls(), 0.0005);
    if (problem) throw new Error(problem);
    close('energy of one state in SAMoS', engine.status().energy, total(), 1e-9);
    for (let i = 0; i < 1500; i++) { advance({ engine }, 100); found.push(engine.status().energy / n); }
    close('mean energy of a rod', mean(found), mean(exact), 0.04 * mean(exact));
  },
  'pair distribution of a dilute gas'() {
    for (const [pair, potential] of [['wca', (r) => (r < 2 ** (1 / 6) ? 4 * (r ** -12 - r ** -6) + 1 : 0)], ['lj', (r) => (r < 2.5 ? 4 * (r ** -12 - r ** -6 - 2.5 ** -12 + 2.5 ** -6) : 0)], ['soft', (r) => (r < 1 ? 5 * (1 - r) ** 2 : 0)]]) {
      const s = simulate({ system: { particles: 2000, packing: 0.02 }, forces: { pair, k: 10 }, activity: { force: 0 }, dynamics: { dt: pair === 'soft' ? 0.01 : 0.0002, temperature: 1 } }), sum = new Float64Array(12);
      advance(s, 15000);
      for (let i = 0; i < 100; i++) { advance(s, 300); s.engine.pairDistribution(3, 12, 2000).forEach((x, b) => { sum[b] += x / 100; }); }
      const expected = Array.from(sum, (_, b) => { let top = 0, all = 0; for (let r = b / 4 + 1e-3; r < (b + 1) / 4; r += 1e-3) { top += r * exp(-potential(r)); all += r; } return top / all; });
      // At this density other particles matter by a few percent.
      close(`${pair}: largest error of g(r)`, Math.max(...expected.map((x, b) => (b > 1 ? abs(x - sum[b]) : 0))), 0, 0.09);
    }
  },
  'particles stay on every surface'() {
    for (const [space] of SPACES.filter(([key]) => SURFACES[key])) for (const integrator of ['brownian', 'nvt']) {
      const s = simulate({ system: { space, particles: 400, packing: 0.6 }, activity: { force: 1, Dr: 0.2 }, dynamics: { integrator, dt: 0.005, temperature: 0.1 } });
      advance(s, 4000);
      const { value, scale } = s.plan, p = rows(s.engine.positions()), n = rows(s.engine.directors()), m = rows(s.engine.normals());
      // Coordinates are single precision here.
      const off = Math.max(...p.map((x) => abs(value(...x.map((c) => c / scale))))), lean = Math.max(...n.map((d, i) => abs(dot(d, m[i])))), size = Math.max(...n.map((d) => abs(hypot(...d) - 1)));
      check(`${space}, ${integrator}: off the surface ${off.toExponential(1)}, director off the tangent ${lean.toExponential(1)}`, off < 3e-5 && lean < 1e-5 && size < 1e-6);
    }
  },
};
runTests(tests);
