export default {
  id: 'lennardjones',
  label: 'Droplets and salt (NVT)',
  scene: {
    system: { particles: 800, packing: 0.25 },
    forces: { pair: 'lj', epsilon: 1, cutoff: 2.5 },
    activity: { force: 0 },
    dynamics: { integrator: 'nvt', temperature: 0.42, gamma: 0.2, dt: 0.005, stepsPerFrame: 30 },
    view: { colour: 'neighbours', directors: 'none', graph: 'energy' },
  },
  guide: {
    intro: 'Passive particles that attract each other, with inertia and at a fixed temperature. A gas that is cooled this far condenses into drops.',
    sections: [
      {
        title: 'What to look for',
        body: ['Small drops form at once. They grow as they meet, and because particles leave the small ones for the large ones. The energy falls while the drops grow.'],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Heat it', set: { 'dynamics.temperature': 1 } },
          { label: 'Cool it', set: { 'dynamics.temperature': 0.42 } },
          { label: 'Freeze it', set: { 'dynamics.temperature': 0.2 } },
          { label: 'No thermostat', set: { 'dynamics.gamma': 0, 'view.graph': 'temperature' } },
          { label: 'With thermostat', set: { 'dynamics.gamma': 0.2, 'view.graph': 'energy' } },
          { label: 'Make them active', set: { 'activity.force': 2, 'activity.Dr': 0.1 } },
          { label: 'Passive', set: { 'activity.force': 0 } },
        ],
        list: ['Without a thermostat (<i>γ</i> = 0) only velocity Verlet is left. The temperature then changes with the potential energy, since their sum is conserved.', 'The pair distribution on the <b>Analysis</b> tab tells a gas, a liquid and a crystal apart.'],
      },
      {
        title: 'Salt',
        body: ['Two kinds of particles with opposite charges and hard cores. They pair up into chains and small crystals in which neighbours have opposite charges.'],
        tries: [
          { label: 'Opposite charges', set: { 'system.particles': 300, 'system.packing': 0.25, 'system.fraction': 0.5, 'forces.pair': 'wca', 'forces.coulomb': 3, 'forces.opposite': true, 'dynamics.temperature': 0.2, 'dynamics.gamma': 1, 'view.colour': 'type' } },
          { label: 'Equal charges', set: { 'system.particles': 300, 'system.packing': 0.25, 'system.fraction': 0.5, 'forces.pair': 'wca', 'forces.coulomb': 3, 'forces.opposite': false, 'dynamics.temperature': 0.2, 'dynamics.gamma': 1, 'view.colour': 'type' } },
          { label: 'Back to the drops', set: { 'system.particles': 800, 'system.fraction': 0, 'forces.pair': 'lj', 'forces.coulomb': 0, 'forces.opposite': false, 'dynamics.temperature': 0.42, 'dynamics.gamma': 0.2, 'view.colour': 'neighbours' } },
        ],
      },
    ],
    references: ['leimkuhler2013'],
  },
};
