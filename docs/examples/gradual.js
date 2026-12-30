export default {
  id: 'gradual',
  label: 'Turning little by little',
  scene: {
    system: { particles: 3000, packing: 0.3 },
    forces: { pair: 'none' },
    activity: { force: 1, Dr: 0.1 },
    alignment: { pair: 'polar', J: 0.1, range: 2 },
    dynamics: { dt: 0.05, stepsPerFrame: 10 },
    view: { colour: 'direction', shape: 'arrows', graph: 'polar' },
  },
  guide: {
    intro: 'The Vicsek model in continuous time. Instead of taking over the mean direction in one step, a particle feels a torque from each neighbour and turns bit by bit. It sounds like a detail, but it changes the picture.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'The particles order as before, but they gather in dense, compact swarms instead of bands.',
          'The reason is that torques <b>add up</b>: with twice as many neighbours a particle turns twice as fast. In a dense swarm alignment is strong and nobody gets away. In the model of Vicsek particles take the <b>mean</b>, which does not get stronger with their number.',
        ],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Much noise', set: { 'activity.Dr': 0.6 } },
          { label: 'Little noise', set: { 'activity.Dr': 0.1 } },
          { label: 'With a body', set: { 'forces.pair': 'soft', 'forces.k': 10, 'view.shape': 'balls' } },
          { label: 'As points', set: { 'forces.pair': 'none', 'dynamics.dt': 0.05, 'dynamics.stepsPerFrame': 10, 'view.shape': 'arrows' } },
          { label: 'Vicsek’s own rule', set: { 'forces.pair': 'none', 'dynamics.integrator': 'vicsek', 'dynamics.dt': 1, 'dynamics.speed': 1, 'dynamics.noise': 0.3, 'dynamics.stepsPerFrame': 1, 'view.shape': 'arrows' } },
          { label: 'Little by little', set: { 'dynamics.integrator': 'brownian', 'dynamics.dt': 0.05, 'dynamics.stepsPerFrame': 10 } },
        ],
        list: ['With a body, particles need room, so the swarms cannot get so dense.'],
      },
    ],
    references: ['farrell2012', 'chepizhko2021', 'chate2020'],
  },
};
