export default {
  id: 'mixture',
  label: 'Active and passive particles',
  scene: {
    system: { particles: 2500, packing: 0.6, fraction: 0.5 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, force2: 0, Dr: 0.005 },
    dynamics: { dt: 0.005, stepsPerFrame: 25 },
    view: { colour: 'type', directors: 'none', graph: 'cluster' },
  },
  guide: {
    intro: 'Half of the particles push themselves. The other half are passive and do not even feel noise: they only move when they are pushed.',
    sections: [
      {
        title: 'What to look for',
        body: ['Active particles sweep the passive ones together. Dense clusters contain both types. The active ones at the edge of a cluster point inwards. Their pressure holds it together.'],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Few active ones', set: { 'system.fraction': 0.9 } },
          { label: 'Half and half', set: { 'system.fraction': 0.5, 'system.sizeRatio': 1 } },
          { label: 'Large passive ones', set: { 'system.fraction': 0.2, 'system.sizeRatio': 2 } },
          { label: 'See through the passive ones', set: { 'view.opacity2': 0.15, 'view.directors': 'mark' } },
          { label: 'See both again', set: { 'view.opacity2': 1, 'view.directors': 'none' } },
        ],
        list: ['On the <b>Forces and activity</b> tab each type has its own force of self-propulsion.', 'Track a few passive particles to see how irregularly they are pushed around.'],
      },
    ],
    references: ['stenhammar2015', 'cates2015'],
  },
};
