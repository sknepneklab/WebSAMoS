// From a scene to SAMoS: the size of the system, the starting configuration, and the list of calls that set up the model.
//
// The engine carries out the calls, and js/pysamos.js writes the same calls into a Python script.

import { Random } from './random.js';
import { SURFACES, gradient, pointOn, project, unitSurface } from './surfaces.js';
import { canTurn, hasChains, hasRods, hasTwoTypes, isActive, isFlat, isSurface, isVicsek, minimises } from './scene.js';

const TOUCH = 2 ** (1 / 6);                 // the distance where the Lennard-Jones force is zero, in units of sigma
const PAD = 0.5;                            // how much further the neighbour list reaches than the forces
export const CONTACT = 1.05;                // how far apart particles are pushed before the start, in units of their contact distance
const { PI, sqrt, max, min, abs, round, floor, ceil, hypot } = Math;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(...a) || 1; return a.map((x) => x / l); };

/**
 * How fast rods turn under a torque. A thin rod of length l whose every part has the same friction, 1/μ in total, has the
 * friction l²/(12 μ) for turning around its middle.
 */
export const turning = ({ rods, dynamics }) => +((12 / rods.length ** 2) * dynamics.mobility).toPrecision(12);

/** Range of the forces and torques that use the neighbour list, from centre to centre */
export function reach(scene) {
  const { system, forces, alignment } = scene;
  const two = system.fraction > 0, largest = two ? max(1, system.sizeRatio) : 1;
  const range = { none: 0, soft: largest * (1 + system.spread), wca: TOUCH * largest, lj: forces.cutoff * largest }[forces.pair];
  const line = hasRods(scene) ? (scene.rods.length - 1) * largest : 0;                 // two rods that touch with their ends
  // Rounded up a little, so that the last digit cannot make it shorter than the cutoff of the force
  return ceil(1000 * max(line + CONTACT * largest * (1 + system.spread), line + range, alignment.pair !== 'none' || isVicsek(scene) ? alignment.range : 0) + 1) / 1000;
}

/** Radii and types of all particles, chain by chain */
function species(scene, random, N) {
  const { fraction, sizeRatio, spread } = scene.system, n = scene.chains.length, chains = N / n;
  const second = random.shuffle(Array.from({ length: chains }, (_, i) => i < round(fraction * chains)));
  const two = hasTwoTypes(scene);
  return Array.from({ length: N }, (_, i) => {
    const b = second[floor(i / n)];
    const size = b ? sizeRatio : 1;
    // line: from the centre of one round end to that of the other, which is what SAMoS calls the length of a rod
    return { type: b && two ? 2 : 1, radius: 0.5 * size * (1 + spread * random.between(-1, 1)), line: hasRods(scene) ? +((scene.rods.length - 1) * size).toPrecision(12) : 0 };
  });
}

/**
 * Size of everything for a scene. The number of particles and the packing fraction give the area or volume; the form
 * of the space gives the rest. Returns { N, particles, box, periodic, constraint, size, unit, scale, area or volume }, and
 * for a round box wall: { type, positions }, the particles that are glued to its edge.
 */
export function layout(scene) {
  const { system, chains } = scene, random = new Random(system.seed), rods = hasRods(scene);
  const n = chains.length, lattice = system.start === 'lattice' && ['plane', 'bulk'].includes(system.space);
  let N = max(1, round(system.particles / n)) * n, grid = null;
  if (lattice && system.space === 'plane' && n === 1 && !rods) {
    const rows = 2 * max(1, round(sqrt((N * 2) / (sqrt(3) * system.aspect)) / 2)), columns = max(2, round(N / rows));
    grid = { rows, columns };
    N = rows * columns;
  } else if (lattice && n === 1 && !rods) {
    grid = { side: max(1, round((N / 4) ** (1 / 3))) };
    N = 4 * grid.side ** 3;
  }
  const particles = species(scene, random, N), rcut = reach(scene), margin = rcut + PAD;
  const plan = { scene, random, N, particles, grid, rcut, periodic: true };
  if (isSurface(scene)) {
    const area = particles.reduce((sum, p) => sum + PI * p.radius ** 2 + 2 * p.radius * p.line, 0) / system.packing;
    plan.area = area;
    if (system.space === 'plane') {
      let aspect = system.aspect;
      if (grid) aspect = grid.columns / (grid.rows * sqrt(0.75));
      if (lattice && (n > 1 || rods)) {                             // chains or rods in rows, all of them straight
        const step = (rods ? max(...particles.map((p) => p.line)) : n - 1) + CONTACT, columns = max(1, round(sqrt(area * aspect) / step)), rows = max(1, ceil(N / n / columns));
        plan.grid = { rows, columns, step };
        aspect = (columns * step) ** 2 / area;
      }
      plan.box = [sqrt(area * aspect), sqrt(area / aspect), max(10, 2.1 * margin)];
      plan.constraint = ['plane', {}];
      plan.size = [['Box', plan.box[0], plan.box[1]]];
      plan.value = (x, y, z) => z;
      plan.scale = 1;
      plan.wrap = [true, true, false];
    } else if (system.space === 'disc') {
      // A row of particles of type 1 that touch each other. Their inner edges lie on the circle that holds the area.
      const R = sqrt(area / PI), ring = R + 0.5, count = max(3, floor(PI / Math.asin(min(1, 0.5 / ring)) + 1e-9));
      plan.wall = { type: wallType(scene), positions: Array.from({ length: count }, (_, i) => [ring * Math.cos((2 * PI * i) / count), ring * Math.sin((2 * PI * i) / count), 0]) };
      plan.radius = R;
      plan.box = [1, 1].map(() => 2 * ring + max(4, 2 * margin)).concat(max(10, 2.1 * margin));
      plan.constraint = ['plane', {}];
      plan.size = [['Radius', R]];
      plan.value = (x, y, z) => z;
      plan.scale = 1;
      plan.wrap = [false, false, false];
      plan.periodic = false;
    } else {
      const surface = SURFACES[system.space];
      plan.unit = unitSurface(system.space, system);
      plan.scale = sqrt(area / plan.unit.area);
      plan.value = plan.unit.value;
      plan.constraint = surface.constraint(system, plan.scale);
      plan.wrap = surface.wrap ?? [false, false, false];
      plan.periodic = plan.wrap.includes(true);
      // Along a side that is not crossed, images have to be too far away to be felt.
      plan.box = surface.extent(system).map((x, k) => 2 * plan.scale * x + (plan.wrap[k] ? 0 : max(4, 2 * margin)));
      plan.size = surface.size(system, plan.scale);
    }
  } else {
    const volume = particles.reduce((sum, p) => sum + (4 / 3) * PI * p.radius ** 3, 0) / system.packing;
    plan.volume = volume;
    plan.scale = 1;
    if (system.space === 'bulk') {
      const side = volume ** (1 / 3);
      plan.box = [side, side, side];
      plan.constraint = ['none', {}];
      plan.size = [['Box side', side]];
      plan.wrap = [true, true, true];
    } else {
      const side = (volume / system.thickness) ** (1 / 3), height = side * system.thickness;
      plan.box = [side, side, height + max(2, margin)];
      plan.constraint = ['slab', { z_lo: -height / 2, z_hi: height / 2 }];
      plan.size = [['Box side', side], ['Distance of the walls', height]];
      plan.wrap = [true, true, false];
      plan.height = height;
    }
  }
  plan.box = plan.box.map((x) => +x.toPrecision(12));
  return plan;
}

/** Why this scene cannot be simulated in this box, or an empty string */
export function problem(scene, { box, periodic, N }) {
  const range = reach(scene);
  if (periodic && min(...box) <= 2 * range)
    return `The box is too small: its shortest side is ${min(...box).toFixed(1)}, and the forces reach ${range.toFixed(1)}. Use more particles or a lower packing fraction.`;
  if (hasRods(scene) && scene.dynamics.integrator !== 'brownian') return 'Rods need Brownian dynamics. In SAMoS, NVT gives inertia to their motion but not to how they turn, FIRE does not bring them to rest, and the Vicsek model does not know them.';
  if (isVicsek(scene) && !isSurface(scene)) return 'In SAMoS the Vicsek model is for particles in the plane or on a surface: in three dimensions it has no noise. Choose Brownian dynamics with polar alignment there.';
  if (scene.system.space === 'disc' && scene.forces.pair === 'none') return 'The wall of the round box is made of particles, so the particles in it have to repel each other. Choose a force between particles.';
  if (scene.forces.coulomb > 0 && N > 5000) return 'With charges every particle feels all others. Use at most 5000 particles.';
  return '';
}

// ------------------------------------------------------------------------------------ starting configuration

/** Remembers where particles are, to find those close to a point */
class Places {
  constructor(box, wrap, width) {
    Object.assign(this, { box, wrap, n: box.map((l) => max(1, floor(l / width))), cells: new Map() });
  }

  cell(p) { return p.map((x, k) => min(this.n[k] - 1, max(0, floor((x / this.box[k] + 0.5) * this.n[k])))); }

  add(p) {
    const key = this.cell(p).join();
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push(p);
  }

  apart(a, b) { return hypot(...a.map((x, k) => { const d = x - b[k]; return this.wrap[k] ? d - this.box[k] * round(d / this.box[k]) : d; })); }

  isFree(p, distance, skip) {
    const c = this.cell(p), sides = c.map((at, k) => {
      const list = [at - 1, at, at + 1].map((x) => (this.wrap[k] ? (x + this.n[k]) % this.n[k] : x));
      return [...new Set(list)];
    });
    for (const i of sides[0]) for (const j of sides[1]) for (const k of sides[2])
      for (const q of this.cells.get(`${i},${j},${k}`) ?? []) if (q !== skip && this.apart(p, q) < distance) return false;
    return true;
  }
}

/** Position, director and tangent plane for particles, before overlaps are removed */
export function place(plan) {
  const { scene, random, N, box, scale, grid, wrap } = plan, { system, chains } = scene, surface = isSurface(scene), n = chains.length;
  const into = (p) => p.map((x, k) => (wrap[k] ? x - box[k] * round(x / box[k]) : x));
  const inSpace = () => {
    if (plan.wall) {
      const r = max(0, plan.radius - 0.5) * sqrt(random.next()), angle = random.between(0, 2 * PI);
      return [r * Math.cos(angle), r * Math.sin(angle), 0];
    }
    return [random.between(-0.5, 0.5) * box[0], random.between(-0.5, 0.5) * box[1], random.between(-0.5, 0.5) * (system.space === 'plane' ? 0 : plan.height ?? box[2])];
  };
  const point = () => (plan.unit ? pointOn(plan.unit, random).map((x) => x * scale) : inSpace());
  const normal = (p) => unit(gradient(plan.value, p.map((x) => x / scale)));
  const onto = (p) => (plan.unit ? project(plan.value, p.map((x) => x / scale)).map((x) => x * scale) : plan.height ? [p[0], p[1], max(-plan.height / 2, min(plan.height / 2, p[2]))] : p);
  /** A direction in the tangent plane, or in space. If it is given, only its part along the surface counts. */
  const direction = (p, along) => {
    let d = along ?? [random.normal(), random.normal(), random.normal()];
    if (surface) {
      const m = normal(p), c = d[0] * m[0] + d[1] * m[1] + d[2] * m[2];
      d = d.map((x, k) => x - c * m[k]);
      if (hypot(...d) < 1e-6) return direction(p, cross(m, [0.36, 0.48, 0.8]));
    }
    return unit(d);
  };
  const { inside = plan.wall ? (x, y) => hypot(x, y) <= plan.radius - 0.4 : () => true } = SURFACES[system.space] ?? {};
  const aligned = () => (system.directors === 'aligned' ? [1, 0, 0] : undefined);
  const positions = [], directors = [];

  if (grid && n === 1 && !hasRods(scene)) {
    for (let i = 0; i < N; i++) {
      if (system.space === 'plane') {
        const row = floor(i / grid.columns), column = i % grid.columns;
        positions.push([((column + 0.25 + 0.5 * (row % 2)) / grid.columns - 0.5) * box[0], ((row + 0.5) / grid.rows - 0.5) * box[1], 0]);
      } else {
        const cell = floor(i / 4), a = box[0] / grid.side, corner = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]][i % 4];
        const at = [cell % grid.side, floor(cell / grid.side) % grid.side, floor(cell / grid.side ** 2)];
        positions.push(at.map((x, k) => (x + corner[k] + 0.25) * a - box[k] / 2));
      }
      directors.push(direction(positions[i], aligned()));
    }
  } else if (n === 1 && !grid) {
    for (let i = 0; i < N; i++) {
      positions.push(into(point()));
      directors.push(direction(positions[i], aligned()));
    }
  } else if (grid) {                                       // chains or rods in rows
    const shift = Array.from({ length: grid.rows }, () => random.next());
    for (let c = 0; c < N / n; c++) {
      const row = c % grid.rows, column = floor(c / grid.rows), back = system.directors !== 'aligned' && random.next() < 0.5;
      for (let i = 0; i < n; i++) {
        positions.push(into([(column + shift[row]) * grid.step + (back ? n - 1 - i : i) - box[0] / 2, ((row + 0.5) / grid.rows - 0.5) * box[1], 0]));
        directors.push([back ? -1 : 1, 0, 0]);
      }
    }
  } else {
    // Chains grow one particle at a time and keep their distance from all others. In a plane this also keeps them from crossing.
    const places = new Places(box, wrap, 1);
    const grow = () => {
      const chain = [into(point())];
      if (!places.isFree(chain[0], 0.9)) return null;
      let along = direction(chain[0], aligned());
      while (chain.length < n) {
        const last = chain.at(-1);
        let next = null;
        for (let attempt = 0; attempt < 12 && !next; attempt++) {
          const turn = 0.15 + 0.12 * attempt, d = direction(last, along.map((x) => x + turn * random.normal()));
          const p = into(onto(last.map((x, k) => x + d[k])));
          if (inside(...p.map((x) => x / scale)) && places.isFree(p, 0.9) && chain.every((q) => q === last || places.apart(p, q) > 0.9)) [next, along] = [p, d];
        }
        if (!next) return null;
        chain.push(next);
      }
      return chain;
    };
    for (let c = 0, attempts = 0; c < N / n; attempts++) {
      if (attempts > 400 * (N / n) + 2000)
        throw new Error(`The chains do not fit: only ${c} of ${N / n} found a place. Use shorter chains or a lower packing fraction${system.space === 'plane' ? ', or start in order' : ''}.`);
      const chain = grow();
      if (!chain) continue;
      c++;
      chain.forEach((p, i) => {
        const [a, b] = i < n - 1 ? [p, chain[i + 1]] : [chain[i - 1], p];
        places.add(p);
        positions.push(p);
        directors.push(direction(p, b.map((x, k) => { const d = x - a[k]; return wrap[k] ? d - box[k] * round(d / box[k]) : d; })));
      });
    }
  }
  return { positions, directors, direction };
}

/** The configuration in the JSON format of SAMoS. swollen: how much wider than they are the particles are made. */
export function configuration(plan, { positions, directors }, swollen = 1) {
  const { scene, N, particles, box, periodic, wall } = plan, n = scene.chains.length;
  const out = {
    format: 'samos', schema_version: 1, box: { lengths: box, periodic },
    particles: particles.map(({ type, radius, line }, i) => ({ id: i, type, r: positions[i], n: directors[i], radius: radius * swollen, ...(line > 0 ? { length: line } : {}), molecule: floor(i / n) })),
  };
  wall?.positions.forEach((r, i) => out.particles.push({ id: N + i, type: wall.type, r, n: [1, 0, 0], radius: 0.5, molecule: N / n + i }));
  if (n > 1) {
    // With FENE bonds the repulsion acts between bonded particles too, and keeps them from collapsing.
    const inside = (i, more) => i % n < n - more, all = Array.from({ length: N }, (_, i) => i), exclude = scene.chains.bond === 'harmonic';
    out.bonds = all.filter((i) => inside(i, 1)).map((i, id) => ({ id, type: 1, particles: [i, i + 1], exclude }));
    if (n > 2) out.angles = all.filter((i) => inside(i, 2)).map((i, id) => ({ id, type: 1, particles: [i, i + 1, i + 2], exclude: false }));
  }
  return out;
}

/** Give the particles velocities that fit the dynamics: random ones for the chosen temperature, or none. */
export function startVelocities(plan, config) {
  const { scene, random } = plan, { integrator, temperature } = scene.dynamics;
  for (const p of config.particles) {
    p.image = [0, 0, 0];
    p.v = [0, 0, 0];
    if (integrator !== 'nvt' || p.id >= plan.N) continue;
    p.v = p.v.map(() => sqrt(temperature) * random.normal());
    if (!isSurface(scene)) continue;
    const m = unit(gradient(plan.value, p.r.map((x) => x / plan.scale))), c = p.v[0] * m[0] + p.v[1] * m[1] + p.v[2] * m[2];
    p.v = p.v.map((x, k) => x - c * m[k]);
  }
}

// ------------------------------------------------------------------------------------------------- the calls

const call = (object, name, params = {}) => ({ object, name, params });
const pairs = (scene) => (hasTwoTypes(scene) ? [[1, 1], [1, 2], [2, 2]] : [[1, 1]]);
/** The particles of the wall have a type of their own. SAMoS wants types without gaps. */
const wallType = (scene) => (scene.system.space !== 'disc' ? 0 : hasTwoTypes(scene) ? 3 : 2);
/** Every type that moves together with the wall, and the wall with itself */
const withWall = (scene) => { const wall = wallType(scene); return !wall ? [] : hasTwoTypes(scene) ? [[1, wall], [2, wall], [wall, wall]] : [[1, wall], [wall, wall]]; };
/** Mean size of two types. If all particles are of type 2, they are the only type there is. */
const contact = (scene, a, b) => {
  const { sizeRatio, fraction } = scene.system, wall = wallType(scene), two = hasTwoTypes(scene);
  const size = (type) => (type === wall ? 1 : two ? (type === 2 ? sizeRatio : 1) : fraction === 1 ? sizeRatio : 1);
  return +((size(a) + size(b)) / 2).toPrecision(12);
};

/** Neighbour list and constraint, which are always needed. If there is a wall, only the others move. */
const frame = (scene, constraint, pad = PAD) => [call('nlist', '', { rcut: reach(scene), pad }), call('constraint', ...constraint), ...(wallType(scene) ? [call('group', 'mobile', { not_type: wallType(scene) })] : [])];
const movers = (scene, calls) => (wallType(scene) ? calls.map((c) => (c.object === 'integrator' ? { ...c, params: { group: 'mobile', ...c.params } } : c)) : calls);

/** Calls that push overlapping particles apart before the start */
export function relaxation(scene, constraint) {
  const move = call('integrator', 'brownian_pos', { mu: 1, temperature: 0, rng: 'none' });
  // Rods have to turn as well, or they stay stuck across each other. push: how hard those are driven apart that cross.
  if (hasRods(scene)) return { dt: 0.1, calls: [...frame(scene, constraint), call('pair', 'rod', { k: 1, push: 2 }), move, call('integrator', 'brownian_align', { nu: 0, mur: +(12 / scene.rods.length ** 2).toPrecision(12) })] };
  const bonds = hasChains(scene) ? [call('bond', 'harmonic', { k: 1, l_eq: 1 })] : [];
  // Particles that differ in size have their radii to go by; for the others the distance can be a little longer than contact.
  const all = [...(hasTwoTypes(scene) ? pairs(scene) : []), ...withWall(scene)];
  const push = scene.system.spread > 0 ? [call('pair', 'soft', { k: 1, use_particle_radii: true })]
    : [call('pair', 'soft', { k: 1, a: CONTACT * contact(scene, 1, 1) }), ...all.map(([a, b]) => call('pair_params', 'soft', { type_1: a, type_2: b, k: 1, a: CONTACT * contact(scene, a, b) }))];
  return { dt: 0.1, calls: movers(scene, [...frame(scene, constraint), ...push, ...bonds, move]) };
}

/** All calls that set up the model of a scene. shift changes the random numbers. */
export function modelCalls(scene, constraint, shift = 0) {
  const { system, chains, forces, activity, alignment, dynamics } = scene, two = hasTwoTypes(scene), turn = canTurn(scene), rods = hasRods(scene);
  const seed = (k) => system.seed + 1 + k + 10 * shift;
  const size = (a, b) => contact(scene, a, b), wall = wallType(scene), vicsek = isVicsek(scene);
  // Vicsek particles can go so far in one step that the list is made again after each of them. Then a short one is faster.
  const calls = frame(scene, constraint, vicsek && dynamics.speed * dynamics.dt > PAD / 2 ? 0.1 : PAD);

  if (forces.pair === 'soft') calls.push(rods ? call('pair', 'rod', { k: forces.k }) : call('pair', 'soft', { k: forces.k, use_particle_radii: true }));
  if (forces.pair === 'wca' || forces.pair === 'lj') {
    const range = (sigma) => (forces.pair === 'wca' ? { WCA: true } : { rcut: +(forces.cutoff * sigma).toPrecision(12) });
    const name = rods ? 'ljrod' : 'lj';
    calls.push(call('pair', name, { epsilon: forces.epsilon, sigma: size(1, 1), ...range(size(1, 1)), ...(forces.pair === 'lj' ? { shifted: true } : {}) }));
    if (two && system.sizeRatio !== 1)
      for (const [a, b] of pairs(scene)) calls.push(call('pair_params', name, { type_1: a, type_2: b, epsilon: forces.epsilon, sigma: size(a, b), ...range(size(a, b)) }));
    // The wall repels and never attracts, and its own particles do not feel each other.
    for (const [a, b] of withWall(scene)) calls.push(call('pair_params', name, { type_1: a, type_2: b, epsilon: a === wall ? 0 : forces.epsilon, sigma: size(a, b), WCA: true }));
  }
  if (forces.coulomb > 0) {
    calls.push(call('pair', 'coulomb', { alpha: forces.coulomb, sigma: size(1, 1) }));
    if (two && (forces.opposite || system.sizeRatio !== 1))
      for (const [a, b] of pairs(scene)) calls.push(call('pair_params', 'coulomb', { type_1: a, type_2: b, alpha: forces.opposite && a !== b ? -forces.coulomb : forces.coulomb, sigma: size(a, b) }));
    for (const [a, b] of withWall(scene)) calls.push(call('pair_params', 'coulomb', { type_1: a, type_2: b, alpha: 0, sigma: size(a, b) }));
  }
  if (hasChains(scene)) {
    calls.push(chains.bond === 'fene' ? call('bond', 'fene', { k: chains.stiffness, r0: 1.5 }) : call('bond', 'harmonic', { k: chains.stiffness, l_eq: 1 }));
    if (chains.length > 2 && chains.bending > 0) calls.push(call('angle', 'cosine', { k: chains.bending }));
  }
  if (forces.gravity !== 0) calls.push(call('external', 'gravity', { g: forces.gravity }));
  if (isActive(scene)) {
    const reversals = activity.kind === 'nematic' ? { nematic: true, tau: activity.tau, seed: seed(2) } : {};
    calls.push(call('external', 'self_propulsion', { alpha: activity.force, ...reversals }));
    // SAMoS takes 0 for every type that is not named here, so all of them are.
    const pushes = [activity.force, ...(two ? [activity.force2] : []), ...(wall ? [0] : [])];
    if (pushes.some((alpha) => alpha !== pushes[0])) pushes.forEach((alpha, i) => calls.push(call('external_params', 'self_propulsion', { type: i + 1, alpha })));
  }
  if (vicsek) calls.push(call('pair_align', 'vicsek', { rcut: alignment.range }));
  else if (turn) {
    if (alignment.pair !== 'none') {
      calls.push(call('pair_align', alignment.pair, { J: alignment.J, rcut: alignment.range }));
      for (const [a, b] of withWall(scene)) calls.push(call('pair_align_params', alignment.pair, { type_1: a, type_2: b, J: 0, rcut: alignment.range }));
    }
    if (alignment.self !== 'none') calls.push(call('external_align', alignment.self === 'polar' ? 'ajpolar' : 'ajnematic', { tau: alignment.tau, normalise: alignment.normalise }));
    if (hasChains(scene) && chains.tangent) calls.push(call('external_align', 'tangent', { tau: chains.tau }));
  }

  const { mobility, temperature, gamma, dt } = dynamics;
  // In SAMoS the angle spreads as nu t, and the usual definition is 2 Dr t.
  const rotation = call('integrator', 'brownian_align', { seed: seed(1), nu: 2 * activity.Dr, mur: rods ? turning(scene) : 1 });
  if (vicsek) calls.push(call('integrator', 'vicsek', { seed: seed(0), v0: dynamics.speed, eta: dynamics.noise, mu: mobility }));
  else if (minimises(scene)) calls.push(call('integrator', 'fire', { dt_max: +(10 * dt).toPrecision(12), f_tolerance: 1e-12, e_tolerance: 1e-15 }));     // FIRE of SAMoS slows particles down only until it reaches these
  else if (dynamics.integrator === 'nvt') {
    calls.push(call('integrator', 'langevin', { seed: seed(0), gamma, method: 'baoab', temperature_control: 'constant', min_val: temperature, max_val: temperature }));
    if (turn) calls.push(rotation);
  } else if (isSurface(scene)) calls.push(call('integrator', 'brownian_pos', { seed: seed(0), mu: mobility, temperature }), rotation);
  else calls.push(call('integrator', 'brownian_sphere', { seed: seed(0), gamma_t: 1 / mobility, gamma_r: 1, temperature, rotation_temp: activity.Dr, rng: 'gaussian' }));
  return movers(scene, calls);
}

/**
 * A time step that should be short enough for these settings: the forces, the noise and the turning all have to change
 * little in one step. The result is a round number.
 */
/** After a change of the forces: a time step that suits them, and as many steps in a frame as keep the pace. Says whether it changed.
 *  It gets longer again only after a change of kind (`other`), so that a slider does not undo what the user has chosen. */
export function fitStep(scene, before, other) {
  const { dynamics } = scene, was = suggestedStep(before), dt = suggestedStep(scene);
  if (dt === was || (dt > was && !other) || (dt < was && dynamics.dt <= dt)) return false;
  const frame = dynamics.stepsPerFrame * dynamics.dt;
  dynamics.dt = dt;
  dynamics.stepsPerFrame = Math.max(1, Math.min(200, Math.round(frame / dt)));
  return true;
}

export function suggestedStep(scene) {
  const { chains, rods, forces, activity, alignment, dynamics } = scene, { integrator, mobility, temperature, gamma } = dynamics;
  const charged = forces.coulomb > 0, hard = ['wca', 'lj'].includes(forces.pair) || charged, bonded = hasChains(scene), fene = bonded && chains.bond === 'fene';
  const epsilon = max(['wca', 'lj'].includes(forces.pair) ? forces.epsilon : 0, charged ? max(1, forces.coulomb) : 0);
  const soft = forces.pair === 'soft' ? forces.k : 0, bond = bonded ? chains.stiffness : 0, bending = bonded ? chains.bending : 0;
  const push = isActive(scene) ? max(abs(activity.force), hasTwoTypes(scene) ? abs(activity.force2) : 0) : 0;
  const vicsek = isVicsek(scene), forced = forces.pair !== 'none' || charged || bonded || forces.gravity !== 0;
  // The Vicsek model is made of steps of length 1. They only have to be shorter if there are forces.
  const limits = [vicsek ? (forced ? 0.1 : 1) : integrator === 'fire' ? 0.02 : 0.01], limit = (top, bottom) => { if (bottom > 0) limits.push(top / bottom); };
  if (vicsek) limit(!forced ? alignment.range / 2 : hard ? 0.01 : 0.1, dynamics.speed);
  if (integrator === 'brownian' || vicsek) {
    limit(0.1, mobility * soft);
    limit(0.2, mobility * bond);
    limit(0.03, mobility * bending);
    limit(0.02, mobility * max(push, abs(forces.gravity)));
    if (hard) limit(0.0005, mobility * epsilon);
    // The stiffness of hard particles grows with the force between them, and a chain pushes its head with all it has.
    if (hard) limit(0.02, mobility * push * (bonded && chains.tangent ? chains.length : 1));
    if (hard && !vicsek) limit(bonded ? 0.00015 : 0.0003, mobility * temperature);
    else if (!vicsek) limit(0.002, mobility * temperature);
    if (fene) limit(0.0001, mobility * max(epsilon, chains.stiffness / 30));
  } else {
    const f = integrator === 'fire' ? 0.2 : 1;           // FIRE makes its steps up to ten times longer
    limit(0.05 * f * 2, sqrt(soft));
    limit(0.05 * f, sqrt(bond));
    limit(0.03 * f, sqrt(bending));
    if (hard) limit(0.005 * f, sqrt(max(epsilon, integrator === 'nvt' ? temperature : 0, push / 20)));
    if (fene) limit(0.002 * f, sqrt(max(epsilon, chains.stiffness / 30)));
    if (integrator === 'nvt') {
      limit(0.1, gamma);
      if (hard || bonded) limit(fene ? 0.004 : 0.02, push / max(0.1, gamma));           // fast particles must not run into each other
    }
  }
  if (canTurn(scene) && !vicsek) {
    if (hasRods(scene)) {                                  // the ends of a rod also move because it turns: how far under a force, and through noise
      const arm = (rods.length - 1) / 2, give = mobility + turning(scene) * arm ** 2, shake = activity.Dr * arm ** 2, crowd = max(1, rods.length / 4);      // a long rod is squeezed by many others at once
      limit(0.2, give * soft);
      if (hard) limit(0.0005, give * crowd * (epsilon + temperature + push / 15));        // the harder they are pressed together, the stiffer they get
      limit(hard ? 0.0003 : 0.002, mobility * temperature + shake);
    }
    limit(0.02, activity.Dr);
    if (alignment.pair !== 'none') limit(0.03, abs(alignment.J));
    if (alignment.self !== 'none') limits.push(0.1 * alignment.tau);
    if (bonded && chains.tangent) limits.push(0.1 * chains.tau);
    if (push > 0 && activity.kind === 'nematic') limits.push(0.1 * activity.tau);
  }
  const step = max(1e-6, min(...limits)) * 1.0001, power = 10 ** floor(Math.log10(step));
  return +([5, 2, 1].find((x) => x * power <= step) * power).toPrecision(1);
}
