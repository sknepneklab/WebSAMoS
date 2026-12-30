// The Python script that goes on in pysamos, made from the same calls as the model on the page.

import { hasChains, hasRods, hasTwoTypes, isFlat, isSurface } from './scene.js';

const value = (v) => (v === true ? 'True' : v === false ? 'False' : typeof v === 'string' ? `'${v}'` : String(v));
const listed = (params) => Object.entries(params).filter(([, v]) => v !== false).map(([key, v]) => `${key}=${value(v)}`);
const written = (name, params) => [`'${name}'`, ...listed(params)].join(', ');

const unequalRods = (scene) => hasRods(scene) && hasTwoTypes(scene) && scene.system.sizeRatio !== 1 && scene.forces.pair !== 'none';

/** What in this model came out wrong in the branch pysamos before the corrections of 25 December 2026 (commit bac7162, and 2bbec41 for rods) */
export function needsCorrections(scene, box, periodic, calls) {
  const list = [], find = (object, name) => calls.filter((c) => c.object === object && c.name === name);
  const other = (name) => [...find('pair', name), ...find('pair_params', name)].some((c) => c.params.sigma !== 1);
  if (scene.system.space === 'saddle') list.push('the constraint "saddle"');
  if (find('bond', 'fene').length) list.push('FENE bonds');
  if (other('lj')) list.push('Lennard-Jones and WCA forces for sigma other than 1');
  if (other('ljrod')) list.push('Lennard-Jones and WCA forces between rods for sigma other than 1');
  if (unequalRods(scene)) list.push('forces between parallel rods of different lengths');
  if (other('coulomb')) list.push('Coulomb repulsion at short distance for sigma other than 1');
  if (scene.dynamics.integrator === 'fire' && isSurface(scene) && !isFlat(scene)) list.push('the FIRE minimiser on curved surfaces');
  if (scene.system.space === 'cylinder') list.push('positions without periodic wrapping on a cylinder');
  const { rcut, pad } = calls[0].params;
  if (periodic && scene.system.space !== 'plane' && Math.min(...box) < 3 * (rcut + pad)) list.push('neighbours in a box less than three cells wide');
  return list;
}

/**
 * calls: the model; status: of the engine; file: name of the JSON file with the particles.
 * frames: how many snapshots the script writes, steps: how many steps it makes.
 */
export function pythonScript({ scene, calls, status, periodic, file, steps, every }) {
  const { dynamics } = scene, find = (object) => calls.filter((c) => c.object === object);
  const [nlist] = find('nlist'), aligned = find('pair_align').length + find('external_align').length > 0;
  const objects = `potential=potential, ${aligned ? 'aligner=aligner, ' : ''}nlist=nlist`;
  const name = file.replace(/\.json$/, ''), corrections = needsCorrections(scene, status.box, periodic, calls);
  const lines = [
    `"""${scene.label}: ${status.particles} particles, made with WebSAMoS at time ${+status.time.toPrecision(6)}.`,
    '',
    `Keep this script and ${file} in one folder and run it with Python 3. It needs pysamos,`,
    'the Python interface of SAMoS (https://github.com/sknepneklab/SAMoS, branch pysamos).',
    ...(corrections.length ? ['', `IMPORTANT: this model needs pysamos of 25 December 2026 or later (commit ${unequalRods(scene) ? '2bbec41' : 'bac7162'}). Older versions lack or`, 'miscalculate:', ...corrections.map((c) => `  - ${c}`)] : []),
    '"""', '',
    'import samos', '',
    `STEPS = ${steps}          # number of time steps`,
    `EVERY = ${every}          # steps between two snapshots`, '',
    `msg = samos.Messenger('${name}.msg')`,
    '# The box, the particles, and bonds if there are any',
    `sys = samos.System('${file}', messenger=msg)`,
    ...find('group').flatMap((c) => ['# The particles of the wall are not in this group, so nothing moves them.', `sys.add_group(${written(c.name, c.params)})`]),
    `nlist = samos.NeighbourList(sys, ${listed(nlist.params).join(', ')})`, '',
    'constraints = samos.Constrainer(sys)',
    ...find('constraint').map((c) => `constraints.add(${written(c.name, c.params)})`), '',
    'potential = samos.Potential(sys)',
    ...find('pair').map((c) => `potential.add_pair('${c.name}', nlist${listed(c.params).map((x) => `, ${x}`).join('')})`),
    ...find('pair_params').map((c) => `potential.set_pair_params(${written(c.name, c.params)})`),
    ...find('bond').map((c) => `potential.add_bond(${written(c.name, c.params)})`),
    ...find('angle').map((c) => `potential.add_angle(${written(c.name, c.params)})`),
    ...find('external').map((c) => `potential.add_external(${written(c.name, c.params)})`),
    ...find('external_params').map((c) => `potential.set_external_params(${written(c.name, c.params)})`), '',
  ];
  if (aligned)
    lines.push('aligner = samos.Aligner(sys)',
      ...find('pair_align').map((c) => `aligner.add_pair('${c.name}', nlist${listed(c.params).map((x) => `, ${x}`).join('')})`),
      ...find('pair_align_params').map((c) => `aligner.set_pair_params(${written(c.name, c.params)})`),
      ...find('external_align').map((c) => `aligner.add_external(${written(c.name, c.params)})`), '');
  lines.push(`integrators = samos.IntegratorManager(sys, constraints, ${objects})`, `integrators.set_dt(${dynamics.dt})`);
  if (find('integrator').some((c) => c.name === 'brownian_align')) lines.push('# In SAMoS nu is twice the rotational diffusion constant.');
  if (find('integrator').some((c) => c.name === 'vicsek')) lines.push('# These particles go along their velocity. SAMoS does not use or change their directors.');
  lines.push(...find('integrator').map((c) => `integrators.add(${written(c.name, c.params)})`), '',
    `simulation = samos.Simulation(sys, integrators, constraints, ${objects})`,
    '# Snapshots for ParaView. With type=\'json\' they can be read by samos.System again.',
    `simulation.add_dump(samos.Dump(sys, '${name}', nlist, type='vtp', start=0, freq=EVERY, multi=True${hasChains(scene) ? ', include_bonds=True' : ''}))`, '',
    'simulation.run(STEPS - 1)          # run(n) makes n + 1 steps',
    `sys.write_configuration('${name}-end.json')`, '');
  return lines.join('\n');
}
