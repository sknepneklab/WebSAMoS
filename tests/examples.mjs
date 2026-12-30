// Do the examples of the page do what their guides say, and does every button in the guides work?
//
//   node tests/examples.mjs [words]        "buttons" presses all of them; the other names are those of the examples

import { EXAMPLES, EXAMPLE_GROUPS } from '../docs/examples/index.js';
import { fitStep } from '../docs/js/model.js';
import { GROUPS, clone, readScene } from '../docs/js/scene.js';
import { REFERENCES } from '../docs/js/references.js';
import { curvatureAt } from '../docs/js/surfaces.js';
import { advance, check, dot, mean, rows, runTests, scene, simulate } from './common.mjs';
import { softest } from './modes.mjs';

const example = (id) => clone(EXAMPLES.find((e) => e.id === id).scene);
/** The scene of an example after pressing buttons */
function press(before, set) {
  const after = clone(before);
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.');
    if (!GROUPS.includes(group) || !Object.hasOwn(after[group], key)) throw new Error(`There is no ${path}`);
    after[group][key] = value;
  }
  const checked = readScene(after);
  if (!Object.hasOwn(set, 'dynamics.dt')) fitStep(checked, before, true);
  return checked;
}
/** Run an example with some settings changed until a given time. */
function run(id, time, set = {}) {
  const s = simulate(press(scene(example(id)), set));
  advance(s, Math.round(time / s.scene.dynamics.dt));
  return s;
}
const status = (s) => s.engine.status();
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const say = (what, value, ok) => check(`${what}: ${typeof value === 'number' ? value.toPrecision(3) : value}`, ok);
/** Averages of the largest cluster over the last part of a run */
function largest(s, time) {
  const list = [];
  for (let i = 0; i < 10; i++) { advance(s, Math.round(time / 10 / s.scene.dynamics.dt)); list.push(status(s).largestCluster); }
  return mean(list);
}

/** The number of particles in cells of size 4 in the plane: variance / mean, which is 1 if particles do not care about each other */
function crowding(s) {
  const [Lx, Ly] = s.plan.box, nx = Math.round(Lx / 4), ny = Math.round(Ly / 4), count = new Array(nx * ny).fill(0);
  for (const [x, y] of rows(s.engine.positions())) count[Math.min(nx - 1, Math.floor((x / Lx + 0.5) * nx)) * ny + Math.min(ny - 1, Math.floor((y / Ly + 0.5) * ny))]++;
  const m = mean(count);
  return mean(count.map((n) => (n - m) ** 2)) / m;
}
/** The share of a surface that has a particle closer than 1.5, seen from points that are spread evenly */
function covered(s) {
  const probe = simulate({ system: { ...s.scene.system, particles: s.plan.N, seed: 77 }, forces: { pair: 'none' }, activity: { force: 0 } }), r = rows(s.engine.positions());
  return mean(rows(probe.engine.positions()).slice(0, 600).map((a) => (r.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.5) ? 1 : 0)));
}

/** What a button in a guide sets */
const button = (id, label) => EXAMPLES.find((e) => e.id === id).guide.sections.flatMap((s) => s.tries ?? []).find((t) => t.label === label).set;
/** The Gaussian curvature at the place of each particle, on a surface of size 1 */
const curvature = ({ engine, plan }) => rows(engine.positions()).map((r) => curvatureAt(plan.unit.value, r.map((x) => x / plan.scale)).gauss);

const buttons = (chosen) => () => {
  for (const { id, scene: source, guide } of chosen) {
    let now = scene(source), s = simulate(now), problem = '';
    const frame = () => { const n = Math.min(3000, 40 * now.dynamics.stepsPerFrame); if (s.engine.run(n) < n) problem ||= s.engine.message(); };
    frame();
    check(`${id} ${problem}`, !problem);
    for (const key of guide.references ?? []) if (!REFERENCES[key]) check(`${id}: reference ${key}`, false);
    for (const { label, set } of guide.sections.flatMap((x) => x.tries ?? [])) {
      if (!set) continue;
      problem = '';
      try {
        const next = press(now, set), groups = Object.keys(set).map((path) => path.split('.')[0]);
        if (['system', 'chains', 'rods'].some((g) => groups.includes(g)) || Object.hasOwn(set, 'forces.pair')) s.create(next); else s.apply(next);
        now = next;
        frame();
      } catch (error) { problem = error.message; }
      check(`${id}: ${label} ${problem}`, !problem);
    }
  }
};

/** The frequency at which a jammed packing swings, and if wanted the part of the motion that is in the softest modes */
function swing(s, withModes = false) {
  const N = s.plan.N, T = 300, path = [], middle = new Float64Array(3 * N);
  for (let t = 0; t < T; t++) { advance(s, 100); const u = Float64Array.from(s.engine.unwrapped()); path.push(u); u.forEach((x, a) => { middle[a] += x / T; }); }
  let frequency = 0, most = 0;
  for (let w = 0.1; w < 0.8; w += 0.005) {
    const c = new Float64Array(3 * N), d = new Float64Array(3 * N);
    path.forEach((u, t) => {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * (t + 0.5)) / T), C = window * Math.cos(w * t), D = window * Math.sin(w * t);
      for (let a = 0; a < 3 * N; a++) { const x = u[a] - middle[a]; c[a] += C * x; d[a] += D * x; }
    });
    let power = 0;
    for (let a = 0; a < 3 * N; a++) power += c[a] ** 2 + d[a] ** 2;
    if (power > most) [frequency, most] = [w, power];
  }
  if (!withModes) return { frequency };
  const still = clone(s.scene);
  still.activity.force = 0;
  s.apply(still);
  advance(s, 60000);
  const all = JSON.parse(s.engine.configuration('{}')).particles, modes = softest(all.map((p) => p.r), all.map((p) => p.radius), N, s.scene.forces.k, 8);
  let total = 0, soft = 0;
  for (const u of path) {
    const part = modes.map(() => 0);
    for (let i = 0; i < N; i++) for (const k of [0, 1]) { const x = u[3 * i + k] - middle[3 * i + k]; total += x * x; modes.forEach(({ mode }, m) => { part[m] += x * mode[2 * i + k]; }); }
    for (const x of part) soft += x * x;
  }
  return { frequency, share: soft / total, low: modes[0].frequency, high: modes.at(-1).frequency };
}

runTests({
  'buttons one': buttons(EXAMPLE_GROUPS[0][1].slice(0, 4)),
  'buttons two': buttons(EXAMPLE_GROUPS[0][1].slice(4)),
  'buttons three': buttons(EXAMPLE_GROUPS[1][1]),
  'buttons four': buttons(EXAMPLE_GROUPS[2][1]),
  'buttons five': buttons(EXAMPLE_GROUPS.slice(3).flatMap(([, list]) => list)),

  'arrows or balls'() {
    for (const { id } of EXAMPLES) {
      const vicsek = EXAMPLE_GROUPS[1][1].some((e) => e.id === id), { shape } = scene(example(id)).view;
      say(`${id} is drawn as`, shape, shape === (vicsek ? 'arrows' : 'balls'));
    }
    // A button that gives particles a size, or takes it away, changes what they look like.
    for (const { id, guide } of EXAMPLE_GROUPS[1][1]) for (const { label, set = {} } of guide.sections.flatMap((s) => s.tries ?? [])) {
      if (id === 'flock' || !Object.hasOwn(set, 'forces.pair')) continue;
      const { shape } = press(scene(example(id)), set).view;
      say(`${id}, "${label}"`, shape, set['view.shape'] === (set['forces.pair'] === 'none' ? 'arrows' : 'balls') && shape === set['view.shape']);
    }
    say('files from before there was a choice', scene({ dynamics: { integrator: 'vicsek' } }).view.shape, scene({ dynamics: { integrator: 'vicsek' } }).view.shape === 'balls');
    let refused = false;
    try { scene({ view: { shape: 'cubes' } }); } catch { refused = true; }
    check('an unknown shape is refused', refused);
  },

  'vicsek model'() {
    const { sections } = EXAMPLES.find((e) => e.id === 'vicsek').guide, noise = sections[1].tries, paper = sections[2].tries;
    const order = (set, steps, last = 40) => { const s = run('vicsek', steps, set), list = []; for (let i = 0; i < last; i++) { if (i) advance(s, 20); list.push(status(s).polar); } return mean(list); };
    const start = order({}, 1, 1), all = noise.map((t) => order(t.set, 1500));
    say('order after one step', start, start < 0.1);
    noise.forEach((t, i) => say(`order, ${t.label.toLowerCase()}`, all[i], [all[i] > 0.95, all[i] > 0.75, all[i] > 0.15 && all[i] < 0.6, all[i] < 0.1][i]));
    const thin = order({ 'system.packing': 0.1, 'dynamics.noise': 0.3 }, 1500), dense = order({ 'system.packing': 0.8, 'dynamics.noise': 0.3 }, 1500);
    say('order at a noise of 0.3, few and many per area', `${thin.toFixed(2)} ${dense.toFixed(2)}`, thin < 0.4 && dense > 0.7);
    // The figure of the paper: [order of all, order of those in range of each other], averaged over several starts
    const near = (s) => { const [L] = s.plan.box, r = rows(s.engine.positions()), n = rows(s.engine.directors()), list = []; r.forEach((a, i) => { for (let j = 0; j < i; j++) if (Math.hypot(...[0, 1].map((k) => { const d = a[k] - r[j][k]; return d - L * Math.round(d / L); })) < 2) list.push(dot(n[i], n[j])); }); return mean(list); };
    const figure = (button, steps) => { const list = [1, 2, 3, 4, 5, 6].map((seed) => { const s = run('vicsek', steps, { ...button.set, 'system.seed': seed }); return [status(s).polar, near(s)]; }); return [0, 1].map((k) => mean(list.map((x) => x[k]))); };
    const groups = figure(paper[0], 100), later = figure(paper[0], 3000), noisy = figure(paper[1], 1000), calm = figure(paper[2], 300);
    say('few, little noise, 100 steps: order of all', groups[0], groups[0] < 0.5);
    say('and of neighbours', groups[1], groups[1] > 0.95);
    say('3000 steps: order of all', later[0], later[0] > 0.9);
    say('many, much noise: order of all', noisy[0], Math.abs(noisy[0] - 0.8) < 0.06);
    say('many, little noise: order of all', calm[0], calm[0] > 0.98);
  },
  bands() {
    /** Averages over a run: how uneven strips across the long side are, the densest and the thinnest one, and the slopes in front of a band and behind it */
    const look = (set, steps = 2000) => {
      const s = run('bands', steps, set), [L] = s.plan.box, bins = Math.round(L / 6), sum = { uneven: 0, top: 0, low: 0, front: 0, back: 0, along: 0, order: 0 }, T = 30;
      for (let k = 0; k < T; k++) {
        advance(s, 40);
        const p = new Array(bins).fill(0), way = mean(rows(s.engine.directors()).map((d) => d[0]));
        for (const [x] of rows(s.engine.positions())) p[Math.min(bins - 1, Math.floor((x / L + 0.5) * bins))] += bins / s.plan.N;
        const steps = p.map((x, i) => (p[(i + 1) % bins] - x) * Math.sign(way));                 // going with the motion
        const now = { uneven: Math.sqrt(mean(p.map((x) => (x - 1) ** 2))), top: Math.max(...p), low: Math.min(...p), front: Math.max(...steps.map((x) => -x)), back: Math.max(...steps), along: Math.abs(way), order: status(s).polar };
        for (const key of Object.keys(sum)) sum[key] += now[key] / T;
      }
      return sum;
    };
    const band = look({}), less = look({ 'dynamics.noise': 0.2 }), gas = look({ 'dynamics.noise': 0.6 }, 500), small = look({ 'system.particles': 500, 'system.aspect': 1 }, 1000);
    say('densest and thinnest strip / mean', `${band.top.toFixed(2)} ${band.low.toFixed(2)}`, band.top > 2.8 && band.low < 0.35);
    say('order, and its part across the band', `${band.order.toFixed(2)} ${band.along.toFixed(2)}`, band.along > 0.85 * band.order && band.order > 0.3);
    say('steepest slope in front / behind', band.front / band.back, band.front > 1.15 * band.back);
    say('unevenness', band.uneven, band.uneven > 0.7);
    say('less noise: unevenness', less.uneven, less.uneven < 0.75 * band.uneven);
    say('less noise: order', less.order, less.order > band.order + 0.1);
    say('too much noise: unevenness and order', `${gas.uneven.toFixed(2)} ${gas.order.toFixed(2)}`, gas.uneven < 0.2 && gas.order < 0.1);
    say('small box: densest and thinnest strip / mean', `${small.top.toFixed(2)} ${small.low.toFixed(2)}`, small.top < 2.2);
  },
  flock() {
    const s = run('flock', 25), way = (r) => { const from = r.engine.unwrapped().slice(), t = 5; advance(r, t / r.scene.dynamics.dt); const d = rows(r.engine.unwrapped()).map((x, i) => x.map((y, k) => y - from[3 * i + k])); return Math.hypot(...[0, 1].map((k) => mean(d.map((x) => x[k])))) / t; };
    say('largest cluster', status(s).largestCluster, status(s).largestCluster > 0.9);
    say('polar order', status(s).polar, status(s).polar > 0.9);
    say('speed of all together', way(s), way(s) > 1.7);
    const lost = run('flock', 20, { 'dynamics.noise': 20 });
    say('much noise: polar order', status(lost).polar, status(lost).polar < 0.25);
    say('much noise: largest cluster', status(lost).largestCluster, status(lost).largestCluster > 0.05 && status(lost).largestCluster < 0.7);
    say('much noise: speed of all together', way(lost), way(lost) < 0.3);
    const loose = run('flock', 20, { 'forces.pair': 'wca' });
    say('only repulsion: largest cluster', status(loose).largestCluster, status(loose).largestCluster < 0.05);
    say('only repulsion: polar order', status(loose).polar, status(loose).polar > 0.5);
  },
  gradual() {
    const tries = Object.fromEntries(EXAMPLES.find((e) => e.id === 'gradual').guide.sections[1].tries.map((t) => [t.label, t.set]));
    const s = run('gradual', 250), body = run('gradual', 120, tries['With a body']), rule = run('gradual', 1000, tries['Vicsek’s own rule']), noisy = run('gradual', 100, tries['Much noise']);
    say('polar order', status(s).polar, status(s).polar > 0.6);
    say('crowding', crowding(s), crowding(s) > 20);
    say('crowding with a body', crowding(body), crowding(body) < crowding(s) / 3);
    say('order for the rule of Vicsek', status(rule).polar, status(rule).polar > 0.6);
    say('crowding for the rule of Vicsek', crowding(rule), crowding(rule) < crowding(s) / 3);
    say('much noise: order', status(noisy).polar, status(noisy).polar < 0.1);
  },
  bothways() {
    /** How many of the pairs in range of each other go more against each other than along */
    const against = (s) => { const [L] = s.plan.box, r = rows(s.engine.positions()), n = rows(s.engine.directors()); let all = 0, bad = 0; r.forEach((a, i) => { for (let j = 0; j < i; j++) if (Math.hypot(...[0, 1].map((k) => { const d = a[k] - r[j][k]; return d - L * Math.round(d / L); })) < 2) { all++; if (dot(n[i], n[j]) < 0) bad++; } }); return bad / all; };
    const kinds = EXAMPLES.find((e) => e.id === 'bothways').guide.sections[1].tries, s = run('bothways', 250), at = [];
    for (let i = 0; i < 6; i++) { advance(s, 400); at.push([status(s).nematic, status(s).polar, against(s)]); }
    const [nematic, polar, facing] = [0, 1, 2].map((k) => mean(at.map((x) => x[k])));
    say('nematic order', nematic, nematic > 0.6);
    say('polar order', polar, polar < 0.4);
    say('pairs that go against each other', facing, facing > 0.05 && facing < 0.2);
    const flock = against(run('bothways', 200, kinds[0].set));
    say('the same with polar alignment', flock, flock < 0.01);
  },
  'both ways and back'() {
    const last = EXAMPLES.find((e) => e.id === 'bothways').guide.sections[1].tries[2], s = run('bothways', 400, last.set), noisy = run('bothways', 100, { 'activity.Dr': 0.3 });
    say('nematic, nematic: nematic order', status(s).nematic, status(s).nematic > 0.3);
    say('nematic, nematic: polar order', status(s).polar, status(s).polar < 0.1);
    say('too much noise: nematic order', status(noisy).nematic, status(noisy).nematic < 0.12);
  },
  curved() {
    const rotation = [1, 2, 3, 4, 5, 6].map((seed) => status(run('curved', 1000, { 'system.seed': seed })).rotation);
    say('rotation on the torus for six seeds', rotation.map((x) => x.toFixed(2)).join(' '), rotation.filter((x) => x > 0.85).length >= 5);
    const s = run('curved', 1000), r = rows(s.engine.positions()), ring = mean(r.map((p) => (Math.hypot(p[0], p[1]) > s.plan.scale ? 1 : 0)));
    say('covered part of the torus', covered(s), covered(s) < 0.45);
    say('closest pair', status(s).closest, status(s).closest < 0.05);
    say('particles on the outer half', ring, ring > 0.95);
    const body = EXAMPLES.find((e) => e.id === 'curved').guide.sections[2].tries[0].set, full = run('curved', 200, body);
    say('with a body, covered part', covered(full), covered(full) > 0.6);
    say('with a body, rotation', status(full).rotation, status(full).rotation > 0.8);
    const sphere = run('curved', 1000, { 'system.space': 'sphere' }), saddle = run('curved', 1500, { 'system.space': 'saddle' });
    say('sphere: rotation', status(sphere).rotation, status(sphere).rotation > 0.6);
    say('sphere: covered part', covered(sphere), covered(sphere) < 0.6);
    say('saddle: particles in the outer third', mean(rows(saddle.engine.positions()).map((p) => (Math.hypot(p[0], p[1]) > 0.667 * saddle.plan.scale ? 1 : 0))), mean(rows(saddle.engine.positions()).map((p) => (Math.hypot(p[0], p[1]) > 0.667 * saddle.plan.scale ? 1 : 0))) > 0.8);
  },

  mips() {
    const on = run('mips', 160), off = run('mips', 40, { 'activity.Dr': 0.5 });
    const a = largest(on, 40), b = largest(off, 40), { polar } = status(on);
    say('largest cluster, turning rarely', a, a > 0.25);
    say('largest cluster, turning often', b, b < 0.2 && b < a / 2);
    const n = on.engine.values('neighbours').slice(), v = on.engine.values('speed').slice(), of = (list, keep) => mean([...list].filter((_, i) => keep(i)));
    say('speed with six neighbours / with less than three', of(v, (i) => n[i] === 6) / of(v, (i) => n[i] < 3), of(v, (i) => n[i] === 6) < 0.5 * of(v, (i) => n[i] < 3));
    say('polar order', polar, polar < 0.1);
  },
  mixture() {
    const s = run('mixture', 120), at = { edge: [], inside: [] }, inward = [];
    for (let k = 0; k < 8; k++) {
      advance(s, 2000);
      const r = rows(s.engine.positions()), n = rows(s.engine.directors()), type = s.engine.types().slice(), [L] = s.plan.box, size = s.engine.values('cluster').slice(), top = size.reduce((a, b) => Math.max(a, b));
      r.forEach((a, i) => {
        if (size[i] !== top) return;
        const pull = [0, 0]; let count = 0;
        for (const b of r) { const d = [b[0] - a[0], b[1] - a[1]].map((x) => x - L * Math.round(x / L)), q = Math.hypot(...d); if (q > 0 && q < 3) { pull[0] += d[0] / q; pull[1] += d[1] / q; count++; } }
        const edge = Math.hypot(...pull) / count;                    // 0 inside, about 0.6 at a straight edge
        (edge > 0.35 ? at.edge : at.inside).push(type[i] === 1 ? 1 : 0);
        if (edge > 0.35 && type[i] === 1) inward.push((n[i][0] * pull[0] + n[i][1] * pull[1]) / Math.hypot(...pull));
      });
    }
    say('share of active particles at the edges of the cluster', mean(at.edge), Math.abs(mean(at.edge) - 0.5) < 0.2);
    say('and inside', mean(at.inside), Math.abs(mean(at.inside) - 0.5) < 0.2);
    say('active ones at the edge point inwards by', mean(inward), mean(inward) > 0.3);
  },
  polymers() {
    // Do parts of different chains that touch lie along each other? 1/2 on average if they do not care, 1 if they are parallel.
    const together = (set) => {
      const s = run('polymers', 8, set), length = s.scene.chains.length, list = [], same = [];
      for (let k = 0; k < 6; k++) {
        advance(s, Math.round(1 / s.scene.dynamics.dt));
        const r = rows(s.engine.positions()), [L] = s.plan.box, wrap = (x) => x - L * Math.round(x / L), chain = (i) => Math.floor(i / length);
        const along = r.map((a, i) => { const [p, q] = i % length === 0 ? [i, i + 1] : [i - 1, i], d = [wrap(r[q][0] - r[p][0]), wrap(r[q][1] - r[p][1])], l = Math.hypot(...d); return d.map((x) => x / l); });
        for (let i = 0; i < r.length; i++) for (let j = 0; j < i; j++) {
          if (chain(i) === chain(j) || Math.hypot(wrap(r[i][0] - r[j][0]), wrap(r[i][1] - r[j][1])) > 1.3) continue;
          const c = along[i][0] * along[j][0] + along[i][1] * along[j][1];
          list.push(c * c); same.push(c);
        }
      }
      return [mean(list), mean(same)];
    };
    const [active, way] = together({}), [passive] = together({ 'activity.force': 0 });
    say('touching parts of two chains lie along each other, active', active, active > 0.7);
    say('and move the same way', way, way > 0.1);
    say('passive', passive, passive < active - 0.03);
  },
  nematic() {
    const s = run('nematic', 120), { nematic, polar } = status(s);
    say('nematic order', nematic, nematic > 0.35);
    say('polar order', polar, polar < 0.1);
    const noisy = status(run('nematic', 30, { 'activity.Dr': 1.5 })).nematic;
    say('nematic order with noise', noisy, noisy < 0.15);
  },
  rods() {
    const measure = (set) => {
      const s = run('rods', 50, set), top = largest(s, 20), near = (name) => mean([...s.engine.values(name)].filter(Number.isFinite));
      return { top, same: near('order'), axis: near('nematic'), closest: status(s).closest };
    };
    const polar = measure({}), nematic = measure({ 'activity.kind': 'nematic' }), dense = measure({ 'activity.kind': 'nematic', 'system.packing': 0.8 }), round = measure({ 'rods.length': 1 });
    say('polar rods: largest cluster', polar.top, polar.top > 0.15);
    say('polar rods: neighbours point the same way', polar.same, polar.same > 0.5);
    say('polar rods: closest pair, squeezed but not crossed', polar.closest, polar.closest > 0.3 && polar.closest < 0.85);
    say('nematic rods: largest cluster', nematic.top, nematic.top < 0.07 && nematic.top < polar.top / 3);
    say('nematic rods: neighbours point the same way', nematic.same, Math.abs(nematic.same) < 0.2);
    say('nematic rods: neighbours have the same axis', nematic.axis, nematic.axis > 0.3);
    say('the same, densely packed', dense.axis, dense.axis > 0.55 && Math.abs(dense.same) < 0.2);
    say('round particles: neighbours point the same way', round.same, Math.abs(round.same) < 0.15);
    say('round particles: largest cluster', round.top, round.top < polar.top);
  },
  selfalignment() {
    const s = run('selfalignment', 120), polar = status(s).polar, without = status(run('selfalignment', 60, { 'alignment.self': 'none' })).polar;
    say('polar order', polar, polar > 0.9);
    say('without self-alignment', without, without < 0.2);
  },
  jamming() {
    // The displacement from now on, in units of the mean radius, as in the paper
    const spread = (set, time) => {
      const s = run('jamming', 100, set), from = s.engine.unwrapped().slice();
      let most = 0;
      for (let t = 0; t < time; t += 10) { advance(s, 1000); most = Math.max(most, 4 * mean(rows(s.engine.unwrapped()).map((r, i) => Math.hypot(...r.map((x, k) => x - from[3 * i + k])) ** 2))); }
      return most;
    };
    const dense = spread({}, 200), loose = spread({ 'system.packing': 0.8 }, 200), hard = spread({ 'activity.force': 0.2 }, 60);
    say('jammed: largest mean square displacement / radius²', dense, dense < 0.1);
    say('packing 0.8', loose, loose > 5);
    say('jammed, pushed hard', hard, hard > 5);
    const open = status(run('jamming', 300, { 'system.space': 'plane' }));
    say('without a wall, polar order', open.polar, open.polar > 0.9);
  },
  'swinging of a jammed packing'() {
    // How much of the motion is in the softest modes that follow from the contacts at rest, and is its frequency theirs?
    const usual = swing(run('jamming', 400), true), less = swing(run('jamming', 400, { 'activity.force': 0.005 }), true);
    say('frequency', usual.frequency, usual.frequency > usual.low && usual.frequency < usual.high);
    say('softest modes', `${usual.low.toFixed(3)} to ${usual.high.toFixed(3)}`, usual.high < 0.5);
    say('part of the motion in the 8 softest of 2000 modes', usual.share, usual.share > 0.5);
    say('frequency for a force 2.5 times weaker', less.frequency, Math.abs(less.frequency / usual.frequency - 1) < 0.25);
    say('part of the motion in the softest modes', less.share, less.share > 0.5);
  },
  'swinging of packings of two sizes'() {
    // It differs from packing to packing, so take several. The paper draws a line with N^-0.3, which gives 1.44.
    const frequency = (particles, seeds) => mean(seeds.map((seed) => swing(run('jamming', 250, { 'system.particles': particles, 'system.seed': seed })).frequency));
    const few = frequency(300, [1, 2, 3, 4, 5, 6]), many = frequency(1000, [1, 2, 3]);
    say('frequency for 300 particles', few, few > 0.3 && few < 0.5);
    say('frequency for 1000 particles', many, many > 0.2 && many < 0.3);
    say('ratio', few / many, few / many > 1.25 && few / many < 1.9);
  },
  bulk() {
    const { polar } = status(run('bulk', 25));
    say('polar order', polar, polar > 0.9);
    const noisy = status(run('bulk', 25, { 'activity.Dr': 3 })).polar;
    say('with noise', noisy, noisy < 0.25);
  },
  sphere() {
    const s = run('sphere', 80), { rotation, polar } = status(s);
    say('rotation as one', rotation, rotation > 0.65);
    say('polar order', polar, polar < 0.25);
    const r = rows(s.engine.positions()), n = rows(s.engine.directors()), axis = [0, 1, 2].map((k) => mean(r.map((x, i) => cross(x, n[i])[k]))), a = Math.hypot(...axis);
    const height = r.map((x) => Math.abs(dot(x, axis)) / a / Math.hypot(...x));                  // evenly spread on a sphere it would be even
    const band = height.filter((h) => h < 0.5).length / r.length, poles = height.filter((h) => h > 0.9).length / r.length;
    say('particles in the half around the equator', band, band > 0.6);
    say('particles in the tenth around the poles', poles, poles < 0.03);
  },
  surfaces() {
    const torus = status(run('surfaces', 60)).rotation;
    say('rotation as one on the torus', torus, torus > 0.7);
    for (const space of ['ellipsoid', 'peanut', 'hourglass', 'cylinder', 'bump', 'gyroid', 'saddle']) {
      const s = run('surfaces', 25, { 'system.space': space }), order = mean([...s.engine.values('order')].filter(Number.isFinite));       // NaN: nobody near
      say(`alignment with neighbours, ${space}`, order, order > 0.8);
    }
  },
  thomson() {
    const defects = (s) => [...s.engine.values('neighbours')].reduce((sum, n) => sum + 6 - n, 0);
    const minimum = (set) => { const s = simulate(press(scene(example('thomson')), set)); while (s.engine.run(200) === 200 && !s.finished() && status(s).steps < 10000); return s; };
    
    const s = minimum({}), twelve = minimum({ 'system.particles': 12 });
    say('largest force on 400 charges', status(s).maxForce, status(s).maxForce < 1e-6);
    say('sum of 6 - neighbours', defects(s), defects(s) === 12);
    say('twelve charges have five neighbours each', [...twelve.engine.values('neighbours')].join(' '), twelve.engine.values('neighbours').every((n) => n === 5));
  },
  // The fives and sevens of a crystal on surfaces with the colours of their curvature
  'where charges go'() {
    const at = (label, seed) => {
      const s = simulate({ ...press(scene(example('thomson')), { ...button('thomson', label), 'system.seed': seed }) }), K = [];
      s.engine.run(3000);
      const n = [...s.engine.values('neighbours')], all = curvature(s);
      for (const [k, test] of [[5, (x) => x <= 5], [6, (x) => x === 6], [7, (x) => x >= 7]]) K[k] = all.filter((_, i) => test(n[i]));
      return K;
    };
    const torus = [1, 2, 3].map((seed) => at('A torus', seed)), long = [1, 2].map((seed) => at('A long ellipsoid', seed)), join = (runs, k) => runs.flatMap((K) => K[k]), outside = (list) => mean(list.map((K) => +(K > 0)));
    say('torus: fives on the outside', outside(join(torus, 5)), outside(join(torus, 5)) > 0.8);
    say('torus: sixes on the outside', outside(join(torus, 6)), outside(join(torus, 6)) < 0.7);
    say('torus: sevens on the outside', outside(join(torus, 7)), outside(join(torus, 7)) < outside(join(torus, 6)));
    say('long ellipsoid: curvature at fives / at sixes', mean(join(long, 5)) / mean(join(long, 6)), mean(join(long, 5)) > 2 * mean(join(long, 6)));
  },
  'where order breaks'() {
    for (const [label, closed] of [['On an ellipsoid', true], ['On a peanut', true], ['On a torus', false]]) {
      const s = run('surfaces', 60, button('surfaces', label)), broken = [], all = [];
      for (let i = 0; i < 10; i++) {
        advance(s, 400);
        const order = [...s.engine.values('nematic')], K = curvature(s);
        broken.push(...K.filter((_, j) => order[j] < 0.6));
        all.push(...K);
      }
      say(`${label}: share of particles without order`, broken.length / all.length, closed ? broken.length > 0 && broken.length < 0.05 * all.length : broken.length === 0);
      if (closed) say(`${label}: curvature there / mean curvature of all places`, mean(broken) / mean(all), mean(broken) > 2 * mean(all));
    }
  },
  // Compared in two parts, because these runs are long
  ...Object.fromEntries([['sediment heavy', { 'forces.gravity': 1.5 }], ['sediment warm', { 'activity.force': 0, 'dynamics.temperature': 0.55 }]].map(([name, other]) => [name, () => {
    const height = (set) => {
      const s = run('sediment', 50, set), z = [], low = -s.plan.box[2] / 2;
      for (let i = 0; i < 20; i++) { advance(s, 500); z.push(...rows(s.engine.positions()).map((r) => r[2])); }
      const bottom = z.reduce((a, b) => Math.min(a, b));
      return mean(z) - bottom;
    };
    const active = height({}), value = height(other);
    say('mean height above the bottom, active', active, active > 1);
    say(name, value, name === 'sediment heavy' ? value < 0.8 * active : value > 1.2 * active);
  }])),
  lennardjones() {
    const cold = run('lennardjones', 150), hot = run('lennardjones', 40, { 'dynamics.temperature': 1 }), per = (s) => status(s).energy / status(s).particles;
    say('energy per particle, cold', per(cold), per(cold) < -1.5);
    say('largest cluster, cold', status(cold).largestCluster, status(cold).largestCluster > 0.25);
    say('energy per particle, hot', per(hot), per(hot) > -1);
    say('largest cluster, hot', status(hot).largestCluster, status(hot).largestCluster < 0.15);
    const salt = EXAMPLES.find((e) => e.id === 'lennardjones').guide.sections[2].tries, opposite = run('lennardjones', 20, salt[0].set), equal = run('lennardjones', 20, salt[1].set);
    const share = (s) => {
      const r = rows(s.engine.positions()), type = s.engine.types().slice(), [L] = s.plan.box; let near = 0, other = 0;
      r.forEach((a, i) => r.forEach((b, j) => { if (j < i && Math.hypot(...[0, 1].map((k) => { const x = a[k] - b[k]; return x - L * Math.round(x / L); })) < 1.45) { near++; if (type[i] !== type[j]) other++; } }));
      return [near / r.length, other / Math.max(1, near)];
    };
    const [pairs, mixed] = share(opposite), [few] = share(equal);
    say('close pairs per particle, opposite charges', pairs, pairs > 0.3);
    say('of these with opposite charges', mixed, mixed > 0.9);
    say('close pairs per particle, equal charges', few, few < pairs / 2);
  },
});
