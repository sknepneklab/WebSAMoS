export default {
  id: 'flock',
  label: 'A flock that stays together',
  scene: {
    system: { particles: 400, packing: 0.2 },
    forces: { pair: 'lj', epsilon: 1, cutoff: 2.5 },
    alignment: { range: 1.5 },
    dynamics: { integrator: 'vicsek', dt: 0.001, speed: 2, noise: 3, stepsPerFrame: 60 },
    view: { colour: 'direction', shape: 'arrows', graph: 'polar' },
  },
  guide: {
    intro: 'Birds in a flock do not get lost in an endless sky, but Vicsek’s particles do. Here they also attract each other when they are near, and repel each other when they are too near. That makes a flock with an edge.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'Droplets form and set off, each its own way. When two of them meet, they merge and agree on a direction. After a time of about 20 a single flock is left that moves as one.',
          'Without the box it would hold together all the same. In the plain Vicsek model every flock comes apart sooner or later, because nothing holds it.',
        ],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Much noise', set: { 'dynamics.noise': 20 } },
          { label: 'Little noise', set: { 'dynamics.noise': 3 } },
          { label: 'Only repulsion', set: { 'forces.pair': 'wca' } },
          { label: 'With attraction', set: { 'forces.pair': 'lj' } },
          { label: 'In a round box', set: { 'system.space': 'disc' } },
          { label: 'In the open', set: { 'system.space': 'plane' } },
        ],
        list: ['With much noise there still are droplets, but they cannot agree where to go, and stay where they are.', 'With repulsion alone the particles agree on a direction but spread out over the whole box.'],
      },
      {
        title: 'About the time step',
        body: ['The forces need short steps. The particles look at their neighbours in every step, so with short steps they do it more often, and the noise has to be larger to have an effect. It grows as <i>η</i>√Δ<i>t</i>.'],
      },
    ],
    references: ['gregoire2003', 'gregoire2004', 'vicsek1995'],
  },
};
