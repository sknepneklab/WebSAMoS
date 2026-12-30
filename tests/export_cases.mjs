// Writes scenes the way the page exports them, and what the engine makes of them, for compare_with_pysamos.py.
//
//   node tests/export_cases.mjs <folder>

import { mkdirSync, writeFileSync } from 'node:fs';
import { EXAMPLES } from '../docs/examples/index.js';
import { pythonScript } from '../docs/js/pysamos.js';
import { SPACES } from '../docs/js/scene.js';
import { advance, simulate } from './common.mjs';

const folder = process.argv[2];
// Rounding errors grow fast where the directions of neighbours nearly cancel, which happens often with much noise. On the saddle
// Vicsek particles that were put back on the rim are asked in the next step if they are beyond it, and there the last digit decides.
const STEPS = { 'example-bands': 100, 'gyroid-vicsek': 100, 'saddle-vicsek': 1 }, stepsOf = (name) => STEPS[name] ?? 400;
const thin = (space) => (['bulk', 'slab'].includes(space) ? 0.2 : 0.5);
const cases = {};
for (const [space] of SPACES) {
  cases[`${space}-polar`] = { system: { space, particles: 300, packing: thin(space) }, activity: { force: 1, Dr: 0.3 }, alignment: { pair: 'polar', J: 0.5, range: 1.4 }, dynamics: { temperature: 0.05 } };
  cases[`${space}-chains`] = {
    system: { space, particles: 200, packing: thin(space) / 2 }, chains: { length: 10, bond: 'fene', stiffness: 30, bending: 5 }, forces: { pair: 'wca' }, activity: { force: 3, Dr: 0.1 }, dynamics: { dt: 0.0001, temperature: 0.1 },
  };
}
Object.assign(cases, {
  'nematic-plane': { system: { particles: 400, spread: 0.2, packing: 0.8 }, activity: { kind: 'nematic', force: 1, tau: 0.5, Dr: 0.1 }, alignment: { pair: 'nematic', J: 1, range: 1.5 } },
  'nematic-bulk': { system: { space: 'bulk', particles: 300, packing: 0.3 }, activity: { kind: 'nematic', force: 1, tau: 0.5, Dr: 0.1 }, alignment: { pair: 'nematic', J: 1, range: 1.5 } },
  'self-polar': { system: { particles: 400, packing: 0.9, spread: 0.1 }, activity: { force: 1 }, alignment: { self: 'polar', tau: 0.5 } },
  'self-nematic': { system: { space: 'sphere', particles: 400, packing: 0.9, spread: 0.1 }, activity: { force: 1 }, alignment: { self: 'nematic', tau: 0.5, normalise: false } },
  'mixture-wca': { system: { particles: 400, packing: 0.5, fraction: 0.4, sizeRatio: 1.4 }, forces: { pair: 'wca' }, activity: { force: 20, force2: 0 }, dynamics: { dt: 0.0002, temperature: 1 } },
  'mixture-soft': { system: { space: 'torus', particles: 400, packing: 0.7, fraction: 0.3, sizeRatio: 0.7 }, activity: { force: 1, force2: 3 } },
  'lj-nvt': { system: { particles: 400, packing: 0.4 }, forces: { pair: 'lj' }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.002, temperature: 0.5, gamma: 2 } },
  'lj-nvt-bulk': { system: { space: 'bulk', particles: 400, packing: 0.2 }, forces: { pair: 'lj' }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.002, temperature: 0.8, gamma: 1 } },
  'lj-sizes': { system: { particles: 400, packing: 0.3, fraction: 0.5, sizeRatio: 1.5 }, forces: { pair: 'lj', epsilon: 2 }, activity: { force: 0 }, dynamics: { dt: 0.0002, temperature: 0.2 } },
  'active-nvt-sphere': { system: { space: 'sphere', particles: 300, packing: 0.4 }, activity: { force: 2 }, alignment: { pair: 'polar' }, dynamics: { integrator: 'nvt', dt: 0.005, temperature: 0.1, gamma: 1 } },
  'verlet': { system: { particles: 300, packing: 0.4 }, forces: { pair: 'wca' }, activity: { force: 0 }, dynamics: { integrator: 'nvt', dt: 0.001, temperature: 1, gamma: 0 } },
  'charges': { system: { particles: 200, packing: 0.2, fraction: 0.5, sizeRatio: 1.2 }, forces: { pair: 'wca', coulomb: 2, opposite: true }, activity: { force: 0 }, dynamics: { dt: 0.0002, temperature: 0.2 } },
  'charges-sphere': { system: { space: 'sphere', particles: 100, packing: 0.1 }, forces: { pair: 'none', coulomb: 5 }, activity: { force: 0 }, dynamics: { dt: 0.001 } },
  'gravity-slab': { system: { space: 'slab', particles: 400, packing: 0.1 }, forces: { pair: 'wca', gravity: 1 }, activity: { force: 5 }, dynamics: { dt: 0.0005, temperature: 0.5 } },
  'gravity-sphere': { system: { space: 'sphere', particles: 300, packing: 0.3 }, forces: { gravity: 1 }, activity: { force: 1 } },
  'fire-plane': { system: { particles: 300, packing: 0.9, spread: 0.2 }, dynamics: { integrator: 'fire', dt: 0.02 } },
  'fire-ellipsoid': { system: { space: 'ellipsoid', particles: 300, packing: 0.9, spread: 0.2 }, dynamics: { integrator: 'fire', dt: 0.02 } },
  'chains-rows': { system: { particles: 400, packing: 0.6, start: 'lattice' }, chains: { length: 20, bending: 10 }, forces: { pair: 'wca' }, activity: { force: 5 }, dynamics: { dt: 0.0005, temperature: 0.1 } },
  'rods-hard-nematic': { system: { particles: 300, packing: 0.5 }, rods: { length: 5 }, forces: { pair: 'wca' }, activity: { kind: 'nematic', force: 2, tau: 0.02, Dr: 0.1 }, dynamics: { dt: 0.0001, temperature: 0.1 } },
  'rods-attractive': { system: { particles: 300, packing: 0.4, fraction: 0.5, sizeRatio: 1.3 }, rods: { length: 3 }, forces: { pair: 'lj' }, activity: { force: 1, force2: 0 }, dynamics: { dt: 0.0001, temperature: 0.2 } },
  'rods-two-lengths': { system: { particles: 400, packing: 0.8, fraction: 0.5, sizeRatio: 0.5, start: 'lattice', directors: 'aligned', spread: 0.2 }, rods: { length: 4 }, forces: { k: 20 }, activity: { force: 2, force2: 1, Dr: 0 }, dynamics: { dt: 0.002 } },
  'rods-align': { system: { particles: 300, packing: 0.6 }, rods: { length: 4 }, forces: { k: 20 }, activity: { force: 1 }, alignment: { pair: 'polar', J: 1, range: 3, self: 'nematic', tau: 1, normalise: true }, dynamics: { dt: 0.002 } },
  'rods-warm': { system: { particles: 300, packing: 0.5 }, rods: { length: 4 }, activity: { force: 0, Dr: 0.4 }, dynamics: { dt: 0.001, temperature: 0.5, mobility: 1.5 } },
  'disc-align-mixture': { system: { space: 'disc', particles: 300, packing: 0.8, fraction: 0.4, sizeRatio: 1.4, spread: 0.1 }, activity: { kind: 'nematic', force: 1, force2: 2, tau: 0.5, Dr: 0.1 }, alignment: { pair: 'nematic', J: 1, range: 1.5, self: 'polar', tau: 1 } },
  'disc-lj': { system: { space: 'disc', particles: 300, packing: 0.4, fraction: 0.5, sizeRatio: 1.3 }, forces: { pair: 'lj', coulomb: 1, opposite: true }, activity: { force: 1, force2: 0 }, dynamics: { dt: 0.0002, temperature: 0.2 } },
  'disc-nvt': { system: { space: 'disc', particles: 300, packing: 0.4 }, forces: { pair: 'wca' }, activity: { force: 1 }, dynamics: { integrator: 'nvt', dt: 0.002, temperature: 0.5, gamma: 1 } },
  'disc-fire': { system: { space: 'disc', particles: 300, packing: 0.95, spread: 0.2 }, dynamics: { integrator: 'fire', dt: 0.02 } },
  ...Object.fromEntries(SPACES.filter(([space]) => !['bulk', 'slab', 'disc'].includes(space)).map(([space]) => [`${space}-vicsek`, { system: { space, particles: 400, packing: 0.4 }, forces: { pair: 'none' }, alignment: { range: 2 }, dynamics: { integrator: 'vicsek', dt: 1, speed: 0.4, noise: 0.2 } }])),
  'vicsek-body': { system: { particles: 400, packing: 0.7, fraction: 0.4, sizeRatio: 1.4 }, forces: { pair: 'soft', k: 5 }, alignment: { range: 1.6 }, dynamics: { integrator: 'vicsek', dt: 0.02, speed: 1, noise: 1, mobility: 1.5 } },
  'vicsek-disc': { system: { space: 'disc', particles: 300, packing: 0.4 }, forces: { pair: 'lj' }, alignment: { range: 1.5 }, dynamics: { integrator: 'vicsek', dt: 0.001, speed: 2, noise: 3 } },
  'vicsek-chains': { system: { particles: 300, packing: 0.3 }, chains: { length: 5 }, forces: { pair: 'soft', k: 10 }, alignment: { range: 1.5 }, dynamics: { integrator: 'vicsek', dt: 0.002, speed: 1, noise: 1 } },
  'crystal': { system: { space: 'bulk', particles: 256, packing: 0.4, start: 'lattice', directors: 'aligned' }, forces: { pair: 'wca' }, activity: { force: 10 }, dynamics: { dt: 0.0002, temperature: 0.1 } },
});
for (const example of EXAMPLES) cases[`example-${example.id}`] = example.scene;

mkdirSync(folder, { recursive: true });
const words = process.argv.slice(3);
for (const [name, parts] of Object.entries(cases)) {
  if (words.length && !words.some((w) => name.includes(w))) continue;
  const s = simulate(parts), { engine, scene, plan } = s;
  writeFileSync(`${folder}/${name}.json`, engine.configuration('{}'));
  writeFileSync(`${folder}/${name}.py`, pythonScript({ scene, calls: s.calls(), status: engine.status(), periodic: plan.periodic, file: `${name}.json`, steps: stepsOf(name), every: stepsOf(name) }));
  advance(s, stepsOf(name));
  writeFileSync(`${folder}/${name}-page.json`, engine.configuration('{}'));
}
