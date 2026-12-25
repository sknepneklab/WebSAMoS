export default {
  id: 'mips',
  label: 'Motility-induced phase separation',
  scene: {
    system: { particles: 2500, packing: 0.5 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, Dr: 0.01 },
    dynamics: { dt: 0.005, stepsPerFrame: 30 },
    view: { colour: 'neighbours', directors: 'none', graph: 'cluster' },
  },
  guide: {
    intro: 'These particles only push each other away. Still, they gather in dense clusters, because they are active.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'Particles that meet head-on block each other. They stay where they are until they have turned, and that takes a time of about 1/<i>D</i><sub>r</sub>. Meanwhile others run into them, and a cluster grows.',
          'Inside a cluster most particles have six neighbours. Clusters merge, break and merge again. The graph shows the share of all particles that belong to the largest one. Give it a time of 200 or more.',
        ],
      },
      {
        title: 'Things to try',
        body: ['What counts is how far a particle gets before it turns, compared with its size: Pe = <i>v</i><sub>0</sub>/(<i>D</i><sub>r</sub><i>σ</i>). Here it is 100.'],
        tries: [
          { label: 'Turn often (Pe = 2)', set: { 'activity.Dr': 0.5 } },
          { label: 'Turn rarely (Pe = 100)', set: { 'activity.Dr': 0.01 } },
          { label: 'More crowded', set: { 'system.packing': 0.6, 'activity.Dr': 0.01 } },
          { label: 'Colour by sixfold order', set: { 'view.colour': 'hexatic' } },
          { label: 'Colour by speed', set: { 'view.colour': 'speed' } },
        ],
        list: ['Particles are slow where it is dense and fast where it is dilute. This is the feedback that drives the separation.'],
      },
    ],
    references: ['fily2012', 'redner2013', 'cates2015'],
  },
};
