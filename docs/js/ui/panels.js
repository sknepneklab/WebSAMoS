// The tabs of the side panel.

import { EXAMPLES } from '../../examples/index.js';
import { suggestedStep, turning } from '../model.js';
import { REFERENCES } from '../references.js';
import { SPACES, canTurn, hasChains, hasRods, hasTwoTypes, isActive, isFlat, isSurface, isVicsek, minimises, touching } from '../scene.js';
import { SURFACES } from '../surfaces.js';
import { QUANTITIES, shownQuantity, usesAxesColours } from '../view/colour.js';
import { controls, live, metrics } from './controls.js';
import { download, format, h } from './dom.js';
import { GRAPHS, graphKey, graphsFor, histogram } from './graphs.js';

/** What the curvatures mean, in the words of the page */
const CURVED = {
  gauss: 'The Gaussian curvature <i>K</i> is the product of the two principal curvatures. It is positive on a dome or in a bowl, negative on a saddle, and zero where the surface can be rolled out flat.',
  mean: 'The mean curvature <i>H</i> is half the sum of the two principal curvatures. It is positive where the surface bulges to the outside. On the bump and the saddle, upwards counts as outside. The gyroid has two equal sides, so there the sign only tells them apart.',
};
const Dr = '<i>D</i><sub>r</sub>', v0 = '<i>v</i><sub>0</sub>';
const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'button', onclick, ...properties }, label);

export function panels(app) {
  const { slider, select, checkbox, choice, section } = controls(app);
  const help = (html) => h('p', { class: 'help-text', html });
  const status = (compute) => h('div', { class: 'model-status' }, live(app, () => (app.frame && app.viewer.fixed ? compute() : '')));
  const rows = (...children) => h('div', { class: `action-row${children.length === 1 ? ' action-row--single' : ''}` }, ...children);

  // ---------------------------------------------------------------- System
  function system(panel) {
    const { system: s } = app.scene, surface = SURFACES[s.space], two = hasTwoTypes(app.scene), most = isSurface(app.scene) ? 1.1 : 0.7;
    const place = (key, label, options) => slider('system', key, label, { onRelease: true, ...options });
    const size = () => app.viewer.fixed.size.map(([name, ...values]) => `${name} ${values.map((v) => format(v)).join(' × ')}`).join(', ');
    panel.append(...[
      section('Space',
        select('system', 'space', 'Particles move', SPACES.map(([key, label]) => [key, SURFACES[key] ? `On a surface: ${label.toLowerCase()}` : label])),
        s.space === 'plane' && place('aspect', 'Width / height', { min: 0.2, max: 6, step: 0.05 }),
        s.space === 'slab' && place('thickness', 'Distance of the walls / box side', { min: 0.05, max: 2, step: 0.05 }),
        ...(surface?.shape ?? []).map(({ key, label, hint, ...range }) => place(key, label, { ...range, hint })),
        h('p', { class: 'help-text' }, live(app, () => (app.viewer.fixed ? `${size()}. The size follows from the number of particles and the packing fraction.` : '')))),
      section('Particles',
        place('particles', 'Number of particles', { min: 10, max: 6000, step: 10 }),
        place('packing', 'Packing fraction <i>φ</i>', { min: 0.01, max: most, step: 0.01, hint: s.space === 'disc' ? 'Area of all particles divided by the area inside the wall.' : isSurface(app.scene) ? 'Area of all particles divided by the area of the surface.' : 'Volume of all particles divided by the volume of the box.' }),
        place('spread', 'Spread of the sizes', { min: 0, max: 0.4, step: 0.01, hint: 'Radii differ by up to this fraction. Only soft repulsion takes notice of it.' }),
        place('fraction', 'Share of type 2', { min: 0, max: 1, step: 0.01, hint: 'Particles of type 2 can have another size and another activity.' }),
        s.fraction > 0 && place('sizeRatio', 'Size of type 2 / type 1', { min: 0.5, max: 2, step: 0.05 }),
        ['plane', 'bulk'].includes(s.space) && choice('system', 'start', 'Start', [['random', 'At random'], ['lattice', 'In order']]),
        choice('system', 'directors', 'Directions at the start', [['random', 'Random'], ['aligned', 'The same']]),
        rows(button('Another seed', () => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1))), button('Start again', () => app.reset()))),
      section('Chains',
        slider('chains', 'length', 'Particles in a chain', { min: 1, max: 100, step: 1, onRelease: true, hint: 'At 1 there are no chains.' }),
        hasChains(app.scene) && [
          select('chains', 'bond', 'Bonds', [['harmonic', 'Harmonic springs'], ['fene', 'FENE']]),
          slider('chains', 'stiffness', 'Stiffness of the bonds <i>k</i>', { min: 1, max: 1000, step: 1 }),
          slider('chains', 'bending', 'Bending stiffness <i>κ</i>', { min: 0, max: 100, step: 0.5 }),
          canTurn(app.scene) && !isVicsek(app.scene) && checkbox('chains', 'tangent', 'Directions follow the chain'),
          canTurn(app.scene) && !isVicsek(app.scene) && app.scene.chains.tangent && slider('chains', 'tau', 'In a time of <i>τ</i>', { min: 0.01, max: 10, step: 0.01, hint: 'A chain whose particles push along it moves like a snake.' }),
          app.scene.chains.bond === 'fene' && help('FENE bonds break if they get longer than 1.5, and then the run stops. They need repulsion between the particles.'),
        ]),
      s.space === 'plane' && !hasChains(app.scene) && section('Rods',
        slider('rods', 'length', 'Length / width', { min: 1, max: 12, step: 0.5, onRelease: true, hint: 'With both round ends. At 1 the particles are round. Rods need the periodic plane.' }),
        hasRods(app.scene) && help('Rods push themselves along their axis. When they hit something, they turn.')),
      two && h('p', { class: 'help-text' }, `Type 1: ${app.viewer.fixed ? app.viewer.fixed.types.filter((t) => t === 1).length : ''}, type 2: ${app.viewer.fixed ? app.viewer.fixed.types.filter((t) => t === 2).length : ''} particles.`),
    ].filter(Boolean));
  }

  // ---------------------------------------------------------------- Forces
  function forces(panel) {
    const { forces: f, activity: a, alignment: l } = app.scene, two = hasTwoTypes(app.scene), turn = canTurn(app.scene), rods = hasRods(app.scene);
    const formulas = {
      soft: '<i>V</i> = ½ <i>k</i> (<i>R</i><sub>i</sub> + <i>R</i><sub>j</sub> − <i>r</i>)² &nbsp;if they overlap',
      wca: '<i>V</i> = 4<i>ε</i> [(<i>σ</i>/<i>r</i>)<sup>12</sup> − (<i>σ</i>/<i>r</i>)<sup>6</sup>] + <i>ε</i> &nbsp;up to 2<sup>1/6</sup><i>σ</i>',
      lj: '<i>V</i> = 4<i>ε</i> [(<i>σ</i>/<i>r</i>)<sup>12</sup> − (<i>σ</i>/<i>r</i>)<sup>6</sup>] &nbsp;up to <i>r</i><sub>cut</sub>',
    };
    panel.append(section('Forces between particles',
      select('forces', 'pair', 'Kind', [['none', 'None'], ['soft', 'Soft repulsion'], ['wca', 'Hard repulsion (WCA)'], ['lj', 'Lennard-Jones']]),
      formulas[f.pair] && h('p', { class: 'equation', html: formulas[f.pair] }),
      formulas[f.pair] && rods && help('For rods <i>r</i> is the shortest distance between the lines in their middle. The force acts there, so it also turns the rods.'),
      f.pair === 'soft' && rods && help('Soft rods can be pushed through each other if <i>k</i> is not much larger than the force of self-propulsion.'),
      f.pair === 'soft' && slider('forces', 'k', 'Stiffness <i>k</i>', { min: 0, max: 100, step: 1 }),
      ['wca', 'lj'].includes(f.pair) && slider('forces', 'epsilon', 'Strength <i>ε</i>', { min: 0, max: 10, step: 0.1 }),
      f.pair === 'lj' && slider('forces', 'cutoff', 'Cutoff <i>r</i><sub>cut</sub> / <i>σ</i>', { min: 1.13, max: 4, step: 0.01 })),
    section('Charges',
      slider('forces', 'coulomb', 'Strength of the Coulomb force', { min: 0, max: 50, step: 0.5, hint: 'Every particle feels all others, which takes time. Use up to about 1000 particles.' }),
      f.coulomb > 0 && two && checkbox('forces', 'opposite', 'Type 2 has the opposite charge'),
      f.coulomb > 0 && help('In a periodic box each particle feels the nearest image of the others. There is no Ewald sum. SAMoS adds a short-range repulsion, so that opposite charges cannot fall into each other.')),
    section('Gravity', slider('forces', 'gravity', 'Strength <i>g</i>', { min: 0, max: 10, step: 0.05, hint: isFlat(app.scene) ? 'Acts along <i>z</i>, so it does nothing in the plane.' : 'Pulls particles down along <i>z</i>.' })));

    if (!turn) {
      panel.append(section('Self-propulsion', help(minimises(app.scene) ? 'FIRE only looks for a minimum of the energy. There is no activity, no alignment and no noise.'
        : 'With inertia, SAMoS cannot turn the directions of particles that move in three dimensions. Activity and alignment are therefore left out. Choose Brownian dynamics on the Dynamics tab to have them.')));
      return;
    }
    if (isVicsek(app.scene)) {
      const { dt } = app.scene.dynamics, forced = f.pair !== 'none' || f.coulomb > 0 || f.gravity !== 0 || hasChains(app.scene);
      panel.append(section('The Vicsek model',
        help('In every step each particle takes the mean direction of all particles within its range, itself included, and makes a random error.'),
        slider('alignment', 'range', 'Range <i>r</i><sub>0</sub>', { min: 1, max: 3, step: 0.05, hint: 'In units of the diameter.' }),
        slider('dynamics', 'noise', 'Noise <i>η</i>', { min: 0, max: +Math.max(1, 1 / Math.sqrt(dt)).toPrecision(2), step: dt > 0.5 ? 0.01 : 0.1, hint: 'The error is an angle drawn evenly from −<i>πη</i>√Δ<i>t</i> to <i>πη</i>√Δ<i>t</i>.' }),
        slider('dynamics', 'speed', `Speed ${v0}`, { min: 0, max: 3, step: 0.01 }),
        status(() => {
          const { dynamics: d, alignment: a } = app.scene, most = 180 * d.noise * Math.sqrt(d.dt), near = (app.viewer.N / app.viewer.fixed.area) * Math.PI * a.range ** 2;
          return `The error is up to ±${format(Math.min(180, most))}°${most >= 180 ? ', so directions are random' : ''}. In one step a particle goes ${format(d.speed * d.dt)} diameters. If all were spread evenly, ${format(near)} would be within its range.`;
        }),
        forced && help(`The forces between particles add <i>μ</i><b>F</b> to the velocity. In the model of 1995 there are none.`)));
      return;
    }
    panel.append(section('Self-propulsion',
      slider('activity', 'force', two ? 'Force of type 1' : 'Force <i>F</i>', { min: 0, max: 50, step: 0.1, hint: 'Every particle pushes itself along its own direction <b>n</b>.' }),
      two && slider('activity', 'force2', 'Force of type 2', { min: 0, max: 50, step: 0.1 }),
      choice('activity', 'kind', 'Kind', [['polar', 'Polar'], ['nematic', 'Nematic']]),
      a.kind === 'nematic' && slider('activity', 'tau', 'Time between reversals <i>τ</i>', { min: 0.05, max: 50, step: 0.05, hint: 'A nematic particle changes between forward and backward at random, after this time on average.' }),
      slider('activity', 'Dr', `Rotational diffusion ${Dr}`, { min: 0, max: 3, step: 0.01, hint: `Directions turn at random. In the plane a particle forgets where it was heading after a time of 1/${Dr}, and in space after half of that.` }),
      status(() => {
        const { dynamics: d, activity } = app.scene, d_ = isSurface(app.scene) ? 1 : 2, rate = d_ * activity.Dr + (activity.kind === 'nematic' ? 2 / activity.tau : 0);
        if (!isActive(app.scene)) return 'The particles do not push.';
        const v = Math.abs(activity.force || activity.force2) * (d.integrator === 'nvt' ? 1 / Math.max(1e-9, d.gamma) : d.mobility);
        return `Alone, a particle has the speed ${format(v)}${rate > 0 ? ` and gets ${format(v / rate)} diameters far before it has turned` : ' and never turns'}.`;
      }),
      rods && app.scene.dynamics.temperature > 0 && status(() => `In thermal equilibrium rods of this length have a rotational diffusion of ${format(app.scene.dynamics.temperature * turning(app.scene))}.`)),
    section('Alignment with neighbours',
      choice('alignment', 'pair', 'Kind', [['none', 'None'], ['polar', 'Polar'], ['nematic', 'Nematic']]),
      l.pair !== 'none' && [
        slider('alignment', 'J', 'Strength <i>J</i>', { min: 0, max: 10, step: 0.05 }),
        slider('alignment', 'range', 'Range', { min: 1, max: 3, step: 0.05, hint: 'In units of the diameter.' }),
        help(l.pair === 'polar' ? 'Particles turn until they point the same way.' : 'Particles turn until they share an axis. They may point in opposite directions.'),
      ]),
    section('Alignment with the own velocity',
      choice('alignment', 'self', 'Kind', [['none', 'None'], ['polar', 'Polar'], ['nematic', 'Nematic']]),
      l.self !== 'none' && [
        slider('alignment', 'tau', 'In a time of <i>τ</i>', { min: 0.05, max: 20, step: 0.05 }),
        checkbox('alignment', 'normalise', 'Whatever the speed'),
        help(`Neighbours push a particle aside, and it turns ${l.self === 'polar' ? 'to where it is really going' : 'its axis along its velocity'}. This is enough to make a dense crowd move together.`),
      ]));
  }

  // -------------------------------------------------------------- Dynamics
  function dynamics(panel) {
    const { dynamics: d } = app.scene, vicsek = isVicsek(app.scene), others = [['nvt', 'NVT (velocity Verlet)'], ['fire', 'FIRE minimiser'], ...(isSurface(app.scene) ? [['vicsek', 'Vicsek model']] : [])], equations = {
      brownian: 'd<b>r</b>/d<i>t</i> = <i>μ</i> <b>F</b> + √(2<i>μT</i>) <b>ξ</b>',
      nvt: 'd<b>v</b>/d<i>t</i> = <b>F</b> − <i>γ</i> <b>v</b> + √(2<i>γT</i>) <b>ξ</b>',
      vicsek: '<i>θ</i> ← direction of Σ<sub>near</sub> <b>v</b><sub>j</sub>, turned at random',
    };
    const about = {
      brownian: 'Without inertia: a particle moves as fast as the force pulls it. This is right for colloids and cells in a liquid.',
      nvt: 'With inertia, for a mass of 1: velocity Verlet steps with a Langevin thermostat between them (the BAOAB scheme of SAMoS). For <i>γ</i> = 0 only velocity Verlet is left, and the energy is conserved.',
      fire: 'Slides downhill to a minimum of the energy, and faster as long as it goes down. The time has no meaning here.',
      vicsek: 'A rule for each step instead of an equation of motion. Every particle takes the mean direction of its neighbours, makes a random error, and moves on with the speed <i>v</i><sub>0</sub>. Range, noise and speed are on the tab Forces and activity.',
    };
    panel.append(section('Motion',
      select('dynamics', 'integrator', 'Integrator', [['brownian', 'Brownian dynamics'], ...(hasRods(app.scene) ? [] : others)]),
      equations[d.integrator] && h('p', { class: 'equation', html: equations[d.integrator] }),
      help(about[d.integrator]),
      hasRods(app.scene) && help('Under a torque, a rod of length <i>l</i> turns with the mobility 12 <i>μ</i>/<i>l</i>², as if every part of it had the same friction. The other integrators are left out for rods: in SAMoS, NVT gives inertia to their motion but not to how they turn, and FIRE does not bring them to rest.'),
      ['brownian', 'vicsek'].includes(d.integrator) && slider('dynamics', 'mobility', 'Mobility <i>μ</i>', { min: 0.01, max: 10, step: 0.01 }),
      ['brownian', 'nvt'].includes(d.integrator) && slider('dynamics', 'temperature', 'Temperature <i>T</i>', { min: 0, max: 5, step: 0.01, hint: 'In units of energy.' }),
      d.integrator === 'nvt' && slider('dynamics', 'gamma', 'Friction <i>γ</i>', { min: 0, max: 20, step: 0.1 }),
      d.integrator === 'fire' && status(() => {
        const s = app.frame.status;
        return s.steps === 0 ? 'Press Run to start.' : s.maxForce < 1e-6 ? `Done: the largest force is ${format(s.maxForce)}.` : `The largest force is still ${format(s.maxForce)}.`;
      })),
    section('Time',
      slider('dynamics', 'stepsPerFrame', 'Steps per frame', { min: 1, max: 200, step: 1, hint: 'How fast the simulation runs on screen.' }),
      slider('dynamics', 'dt', 'Time step Δ<i>t</i>', vicsek ? { min: 0.001, max: 1, step: 0.001, hint: 'Part of the model: it says how often particles look at their neighbours. In the model of 1995 it is 1. With forces it has to be shorter.' }
        : { min: 0.0001, max: 0.02, step: 0.0001, hint: 'Has to be shorter for stronger forces and more noise. The run stops if it is too long.' }),
      rows(button('Suggest a time step', () => {
        const dt = suggestedStep(app.scene);
        if (dt === app.scene.dynamics.dt) app.notice(`${dt} is a good choice for these settings.`);
        else app.change('dynamics', 'dt', dt);
        app.sidebar.renderPanel();
      }))),
    section('Displacement', help('The mean-square displacement on the Analysis tab is measured from the last change of the model, or from now on:'), rows(button('Start measuring from now', () => app.measureAgain()))));
  }

  // --------------------------------------------------------------- Display
  function display(panel) {
    const { view, system: { space } } = app.scene, two = hasTwoTypes(app.scene), surface = !!SURFACES[space], flat = isFlat(app.scene);
    const held = h('input', { type: 'checkbox', onchange: () => app.hold(held.checked) }), quantity = shownQuantity(app.scene);
    held.checked = app.viewer.scale.held;
    const count = (what) => live(app, () => String(app[what].size));
    const turn = (name, label) => button(label, () => app.viewer.lookFrom(name));
    const percent = { min: 0, max: 1, step: 0.01 };
    panel.append(
      section('Colour',
        select('view', 'colour', 'Particles', [['plain', 'Plain'], ...Object.entries(QUANTITIES).filter(([key, q]) => !q.needs || q.needs(app.scene) || key === view.colour).map(([key, q]) => [key, q.label])]),
        quantity && !quantity.types && !quantity.chains && !quantity.cyclic && [
          select('view', 'map', 'Colours for amounts', [['viridis', 'Viridis'], ['blues', 'Blues']]),
          h('label', { class: 'checkbox' }, held, 'Keep the present colour range'),
        ],
        surface && select('view', 'surfaceColour', 'Surface', [['plain', 'Plain'], ['gauss', 'Gaussian curvature'], ['mean', 'Mean curvature']]),
        surface && view.surfaceColour !== 'plain' && help(CURVED[view.surfaceColour] + ' The colours are clearest if the surface is opaque and the particles are small.'),
        select('view', 'background', 'Background', [['paper', 'Paper'], ['white', 'White'], ['black', 'Black']])),
      section('Directors and velocities',
        checkbox('view', 'directors', 'Directors as arrows'),
        checkbox('view', 'velocities', 'Velocities as arrows'),
        view.velocities && slider('view', 'arrows', 'Length of the velocity arrows', { min: 0.2, max: 5, step: 0.1 }),
        view.velocities && status(() => `An arrow one diameter long stands for a speed of ${format(app.viewer.speedUnit / app.scene.view.arrows)}.`),
        view.shape === 'balls' && checkbox('view', 'caps', 'A cap on the front of each particle')),
      section('Particles',
        select('view', 'shape', 'Drawn as', [['balls', hasRods(app.scene) ? 'Rods' : 'Balls'], ['arrows', 'Arrows']]),
        two && h('div', { class: 'action-row' }, checkbox('view', 'show1', 'Type 1'), checkbox('view', 'show2', 'Type 2')),
        slider('view', 'opacity', two ? 'Opacity of type 1' : 'Opacity', percent),
        two && slider('view', 'opacity2', 'Opacity of type 2', percent),
        slider('view', 'others', 'Opacity of all but the chosen ones', { ...percent, hint: 'Chosen are the selected particles, or else those that are tracked or labelled.' }),
        slider('view', 'size', 'Drawn size', { min: 0.1, max: 1.5, step: 0.05 }),
        hasChains(app.scene) && checkbox('view', 'bonds', 'Bonds')),
      section('Chosen particles',
        help('Click a particle to select it, and hold Shift to add more. With the loop you select a region. Then track, label, hide or follow what is selected. The tools at the right do the same with one click.'),
        select('view', 'trails', 'Paths', [['none', 'None'], ['chosen', 'Of tracked particles'], ['all', 'Of all particles']]),
        view.trails !== 'none' && slider('view', 'memory', 'Length of the paths, in frames', { min: 10, max: 1000, step: 10 }),
        select('view', 'labels', 'Labels', [['none', 'None'], ['chosen', 'On labelled particles'], ['all', 'On all particles']]),
        h('p', { class: 'help-text' }, 'Tracked: ', count('tracked'), ', labelled: ', count('labelled'), ', hidden: ', count('hidden'), '.'),
        rows(button('Show hidden ones', () => app.forget('hidden')), button('Remove labels', () => app.forget('labelled')), button('Stop tracking', () => app.forget('tracked')),
          button('Track ten', () => {
            const free = Array.from({ length: app.viewer.N }, (_, i) => i).filter((i) => !app.tracked.has(i));
            app.mark('tracked', Array.from({ length: Math.min(10, free.length) }, () => free.splice(Math.floor(Math.random() * free.length), 1)[0]));
          }))),
      section('View',
        h('div', { class: 'control' }, h('div', { class: 'control__label' }, 'Look from'), rows(turn('top', 'The top'), turn('front', 'The front'), turn('side', 'The side'), turn('slanted', 'Above and aside'))),
        checkbox('view', 'spin', 'Turn slowly'),
        !flat && checkbox('view', 'perspective', 'Perspective'),
        (!flat || view.fog !== 0.3) && slider('view', 'fog', 'Fade with distance', percent),
        surface && slider('view', 'surface', 'Opacity of the surface', percent),
        surface && SURFACES[space].lines[0] > 0 && checkbox('view', 'grid', 'Lines on the surface'),
        (!surface || SURFACES[space].wrap) && checkbox('view', 'box', space === 'disc' ? 'Wall' : space === 'slab' ? 'Box and walls' : 'Periodic box'),
        space === 'plane' && checkbox('view', 'copies', 'Periodic copies')),
      section('Cut',
        select('view', 'slice', 'Show only a slice', [['none', 'No'], ['x', 'Across x'], ['y', 'Across y'], ...(flat ? [] : [['z', 'Across z']])]),
        view.slice !== 'none' && [slider('view', 'cutLow', 'From', percent), slider('view', 'cutHigh', 'To', percent)]),
      section('Graph on the picture',
        select('view', 'graph', 'Show', [['none', 'None'], ...graphsFor(app.scene).map(([key, g]) => [key, g.label]), ...(GRAPHS[view.graph] && !graphsFor(app.scene).some(([key]) => key === view.graph) ? [[view.graph, GRAPHS[view.graph].label]] : [])])),
    );
  }

  // -------------------------------------------------------------- Analysis
  function analysis(panel) {
    const now = (read) => () => (app.frame ? read(app.frame.status) : NaN), turn = canTurn(app.scene);
    panel.append(h('section', { class: 'panel-section' }, h('h2', {}, 'Now'), metrics(app, [
      ['Particles', now((s) => String(s.particles))],
      ['Energy per particle', now((s) => s.energy / s.particles)],
      ...(app.scene.dynamics.integrator === 'nvt' ? [['Kinetic temperature', now((s) => s.temperature)]] : []),
      ...(turn ? [['Polar order', now((s) => s.polar.toFixed(3))], ['Nematic order', now((s) => s.nematic.toFixed(3))]] : []),
      ['Largest cluster', now((s) => `${Math.round(s.largestCluster * s.particles)} particles`)],
      ['Closest pair', now((s) => s.closest)],
      ['Largest force', now((s) => s.maxForce)],
    ]), help(`Two particles belong to one cluster if ${hasRods(app.scene) ? 'the lines in their middle' : 'their centres'} are closer than ${app.scene.forces.pair === 'soft' ? 'the sum of their radii, so that they overlap' : `${touching(app.scene)} times the sum of their radii`}. ${isSurface(app.scene) && !hasRods(app.scene) ? 'Neighbours are particles with nobody in between: there is an empty circle through both of them, as in a Delaunay triangulation, and they are closer than 1.7 times that sum.' : 'Neighbours are closer than 1.4 times that sum.'}`)));

    const bars = histogram(app), shown = shownQuantity(app.scene), counted = shown && !shown.types && !shown.chains && !usesAxesColours(app.scene);
    panel.append(h('section', { class: 'panel-section' },
      h('h2', {}, `Distribution: ${(counted ? shown.label : 'nothing chosen').toLowerCase()}`),
      counted ? bars.element : help('Colour the particles by a quantity on the Display tab to see how it is distributed.')));
    if (counted) app.shownGraphs.add({ element: bars.element, refresh: () => bars.fill() });

    for (const [key, spec] of graphsFor(app.scene)) {
      const graph = spec.make();
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, spec.label), graph.element, graphKey(spec),
        key === 'msd' && rows(button('Start measuring from now', () => app.measureAgain())),
        key === 'pairs' && help(`An average over the run since the last change. ${app.scene.system.space === 'disc' ? 'Near the wall there are fewer neighbours, so it falls below 1 at large distance.' : isSurface(app.scene) && !isFlat(app.scene) ? 'Distances are straight lines through space, so it is only exact for distances much smaller than the surface.' : app.scene.system.space === 'slab' ? 'Near the walls there are fewer neighbours, so it falls below 1 at large distance.' : ''}`)));
      app.shownGraphs.add({ element: graph.element, refresh: () => spec.fill(graph, app) });
    }
  }

  // ---------------------------------------------------------------- Export
  function exporting(panel) {
    const message = h('p', { class: 'help-text', role: 'status' }), remarks = h('div', { class: 'help-text', role: 'status' });
    const input = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: async () => {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          await app.loadScene(data?.format === 'samos' ? data.metadata?.scene : data);       // files for pysamos contain the settings too
          app.sidebar.renderPanel();
        } catch (error) {
          message.textContent = `Not loaded. ${error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message}`;
        }
      },
    });
    const forSamos = async (what) => {
      const list = await app.saveForSamos(what);
      remarks.replaceChildren(...(list.length ? [h('p', {}, 'This model needs the pysamos branch of SAMoS of 25 December 2026 or later. Older versions lack or miscalculate:'), h('ul', {}, ...list.map((text) => h('li', {}, text)))]
        : [h('p', {}, 'This model runs in the pysamos branch of SAMoS as it is.')]));
    };
    const scene = () => JSON.stringify({ ...app.scene, id: 'free' }, null, 2);
    const group = (title, text, ...children) => h('section', { class: 'panel-section' }, h('h2', {}, title),
      h('p', { class: 'panel-section__desc' }, text), h('div', { class: 'action-row' }, ...children));
    panel.append(
      group('Picture', 'What is on screen, as a PNG file. The large one has three times as many pixels in each direction, for print.', button('Save picture', () => app.savePicture()), button('Large picture', () => app.savePicture(3))),
      group('Go on with pysamos', 'The particles as they are now as a JSON file that SAMoS reads, and a Python script that runs them in pysamos with the present settings. Keep both in one folder.',
        button('Both files', () => forSamos('both')), button('Python script', () => forSamos('script')), button('JSON file', () => forSamos('json'))),
      remarks,
      group('Settings', 'All settings as a JSON file. Loading it makes the same system again. The particles start from the beginning.',
        button('Save settings', () => download('websamos-scene.json', scene(), 'application/json')), button('Load settings', () => input.click())),
      group('Data', 'Tables in CSV format: one row per particle as it is now, or one row per recorded instant.',
        button('Particles', () => app.saveParticles()), button('Time series', () => app.saveHistory())),
      input, message,
      h('section', { class: 'panel-section' }, h('h2', {}, 'Settings now'),
        h('textarea', { readonly: true, 'aria-label': 'Settings as JSON', spellcheck: 'false' }, scene())),
    );
  }

  // ----------------------------------------------------------------- Guide
  const rich = (tag, html, properties = {}) => h(tag, { ...properties, html });

  function guide(panel) {
    const example = EXAMPLES.find((e) => e.id === app.scene.id);
    if (example) {
      const { intro, sections, references = [] } = example.guide;
      panel.append(h('section', { class: 'panel-section guide' },
        h('h2', {}, example.label), rich('p', intro),
        ...sections.flatMap((s) => [
          h('h3', {}, s.title),
          ...(s.body ?? []).map((text) => rich('p', text)),
          s.tries && h('div', { class: 'tries' }, ...s.tries.map((t) => button(t.label, () => app.attempt(t)))),
          s.list && h('ul', {}, ...s.list.map((text) => rich('li', text))),
        ])));
      if (references.length) panel.append(sources('Further reading', references));
    }
    panel.append(h('section', { class: 'panel-section guide' },
      h('h2', {}, 'The model'),
      rich('p', 'Particles are round, or in the plane they can be rods. Each one has a position <b>r</b> and a direction <b>n</b>, along which it can push itself. They move in a flat periodic box, in space, or on a curved surface.'),
      rich('p', 'All lengths are in units of the diameter of a particle of type 1.'),
      h('h3', {}, 'Motion'),
      rich('p', 'd<b>r</b>/d<i>t</i> = <i>μ</i> ( <i>F</i> <b>n</b> + Σ <b>F</b><sub>ij</sub> ) + √(2<i>μT</i>) <b>ξ</b>', { class: 'equation' }),
      rich('p', `This is Brownian dynamics: a particle moves as fast as the forces pull it. <i>F</i> is the force of self-propulsion, so a free particle has the speed ${v0} = <i>μF</i>. <b>F</b><sub>ij</sub> is the force from particle <i>j</i>, and <b>ξ</b> is white noise. On the Dynamics tab you can give the particles inertia instead, or look for a minimum of the energy.`),
      h('h3', {}, 'Directions'),
      rich('p', 'd<i>θ</i>/d<i>t</i> = torques + √(2<i>D</i><sub>r</sub>) <i>ξ</i>', { class: 'equation' }),
      rich('p', `The angle <i>θ</i> of <b>n</b> diffuses with the constant ${Dr}. Torques can align it with the neighbours or with the velocity of the particle itself. <b>Polar</b> alignment makes directions equal: <i>J</i> sin(<i>θ</i><sub>j</sub> − <i>θ</i><sub>i</sub>). <b>Nematic</b> alignment makes axes equal: <i>J</i> sin 2(<i>θ</i><sub>j</sub> − <i>θ</i><sub>i</sub>).`),
      rich('p', 'With <b>nematic</b> self-propulsion a particle moves back and forth along its axis. It reverses at random, on average after a time <i>τ</i>.'),
      h('h3', {}, 'The Vicsek model'),
      rich('p', '<i>θ</i><sub>i</sub> ← direction of Σ<sub><i>r</i><sub>ij</sub> ≤ <i>r</i><sub>0</sub></sub> <b>v</b><sub>j</sub> + <i>πη</i>√Δ<i>t</i> · <i>u</i>', { class: 'equation' }),
      rich('p', `This is another kind of motion, also on the Dynamics tab. There are steps and no forces that turn particles: in each step a particle takes the mean direction of all within the range <i>r</i><sub>0</sub>, itself included, with an error, where <i>u</i> is drawn evenly from −1 to 1. Then it moves on with the speed ${v0}. For Δ<i>t</i> = 1 this is the model of 1995, whose noise was measured as 2<i>πη</i>.`),
      h('h3', {}, 'Rods'),
      rich('p', 'A rod is a disc that has been moved along a line in the direction <b>n</b>. Two rods push each other where these lines are closest. If this is not in the middle of a rod, the force also turns it. A rod of length <i>l</i> turns with the mobility 12 <i>μ</i>/<i>l</i>², as if every part of it had the same friction.'),
      h('h3', {}, 'Curved surfaces'),
      rich('p', 'A surface is given by an equation <i>g</i>(<b>r</b>) = 0. After every step, particles are put back onto it, and velocities and directions are turned into the plane that touches it. Forces act along the straight line between particles, and only the part along the surface moves them.'),
      rich('p', 'The saddle has a rim, where particles are reflected. All other surfaces are closed or go on through the periodic boundary.'),
      rich('p', 'On the Display tab a surface can be coloured by its mean or its Gaussian curvature.'),
      h('h3', {}, 'What the measures mean'),
      rich('p', '<b>Polar order</b> |⟨<b>n</b>⟩| is 1 if all particles point the same way and close to 0 if they point anywhere. <b>Nematic order</b> asks the same about axes. On closed surfaces particles cannot all point the same way. <b>Rotation as one</b> is large if all of them circle around a common axis. For an even swirl on a sphere it is π/4 ≈ 0.79.'),
      rich('p', '<b>Sixfold order</b> |<i>ψ</i><sub>6</sub>| is 1 for a particle whose neighbours form a regular hexagon.'),
      h('h3', {}, 'The picture'),
      rich('p', 'Drag to turn the picture, or to move it if the system is flat. With Shift or the right button it is the other way round. Zoom with the wheel or two fingers. Arrow keys and + − work too, and 0 shows everything.')));
    panel.append(sources('About active matter', ['marchetti2013', 'bechinger2016', 'sknepnek2015']));
    if (!isSurface(app.scene) || app.scene.dynamics.integrator !== 'brownian') panel.append(sources('About the integrators', ['leimkuhler2013', 'bitzek2006']));
  }

  function sources(title, keys) {
    return h('section', { class: 'panel-section' }, h('h2', {}, title), h('ul', { class: 'sources' },
      ...keys.map((key) => h('li', {}, `${REFERENCES[key][0]}. `, h('a', { href: `https://doi.org/${REFERENCES[key][1]}`, target: '_blank', rel: 'noopener' }, `doi:${REFERENCES[key][1]}`)))));
  }

  // --------------------------------------------------------------- Credits
  function credits(panel) {
    const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
    panel.append(h('section', { class: 'panel-section guide' }, h('h2', {}, 'Credits'),
      h('p', {}, h('b', {}, 'Rastko Sknepnek'), h('br'), 'University of Dundee'),
      h('p', {}, 'The engine is ', link('https://github.com/sknepneklab/SAMoS', 'SAMoS'), ', Soft Active Matter on Surfaces, by Rastko Sknepnek and Silke Henkes. Its C++ code is compiled to WebAssembly and runs entirely in your browser. The active vertex model of SAMoS is not included.'),
      h('p', {}, 'The look of the page is that of Active Matter Explorer and Vertex Model Explorer.'),
      h('p', {}, 'Released under the GNU General Public License, version 3, like SAMoS.')));
  }

  return [
    { id: 'guide', label: 'Guide', icon: 'notes', render: guide },
    { id: 'system', label: 'System', icon: 'system', render: system },
    { id: 'forces', label: 'Forces and activity', icon: 'forces', render: forces },
    { id: 'dynamics', label: 'Dynamics', icon: 'parameters', render: dynamics },
    { id: 'display', label: 'Display', icon: 'visualisation', render: display },
    { id: 'analysis', label: 'Analysis', icon: 'analysis', render: analysis },
    { id: 'export', label: 'Export', icon: 'export', render: exporting },
    { id: 'credits', label: 'Credits', icon: 'credits', render: credits },
  ];
}
