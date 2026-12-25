export default {
  id: 'polymers',
  label: 'Active polymers',
  scene: {
    system: { particles: 1500, packing: 0.3 },
    chains: { length: 25, bond: 'harmonic', stiffness: 200, bending: 5, tangent: true, tau: 0.05 },
    forces: { pair: 'wca', epsilon: 1 },
    activity: { force: 1, Dr: 0.1 },
    dynamics: { temperature: 0.1, dt: 0.0002, stepsPerFrame: 60 },
    view: { colour: 'chain', directors: 'none' },
  },
  guide: {
    intro: 'Sixty flexible chains of 25 particles. Every particle pushes along its chain, so that a chain follows its own head like a snake.',
    sections: [
      {
        title: 'What to look for',
        body: ['Chains that meet turn and move on side by side for a while, more often the same way than against each other. That is how bundles form that move as one.'],
      },
      {
        title: 'Things to try',
        body: ['Activity and noise bend the chains, and the bending stiffness <i>κ</i> keeps them straight.'],
        tries: [
          { label: 'Long and soft', set: { 'chains.length': 50, 'chains.bending': 3, 'system.packing': 0.2 } },
          { label: 'Stiff', set: { 'chains.length': 25, 'chains.bending': 60, 'system.packing': 0.3 } },
          { label: 'Crowded and stiff', set: { 'chains.length': 25, 'chains.bending': 30, 'system.packing': 0.4 } },
          { label: 'Passive', set: { 'activity.force': 0 } },
          { label: 'Active again', set: { 'activity.force': 1 } },
          { label: 'On a sphere', set: { 'system.space': 'sphere', 'chains.length': 25, 'chains.bending': 10, 'system.packing': 0.4 } },
        ],
        list: ['A single chain that is long and soft can wind up into a spiral when its head runs into its own tail (Isele-Holder and others, below). That is rare and takes long runs.', 'Select a particle and choose <b>Whole chain</b>, then track or follow it.', 'With FENE bonds on the <b>System</b> tab the chains become those of Kremer and Grest. They need a much shorter time step.'],
      },
    ],
    references: ['iseleholder2015', 'prathyusha2018', 'kremer1990'],
  },
};
