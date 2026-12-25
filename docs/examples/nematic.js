export default {
  id: 'nematic',
  label: 'Active nematic',
  scene: {
    system: { particles: 2500, packing: 0.6 },
    forces: { pair: 'soft', k: 10 },
    activity: { force: 1, kind: 'nematic', tau: 1, Dr: 0.05 },
    alignment: { pair: 'nematic', J: 1, range: 1.5 },
    dynamics: { dt: 0.01, stepsPerFrame: 15 },
    view: { colour: 'axis', directors: 'none', graph: 'nematic' },
  },
  guide: {
    intro: 'These particles go back and forth along their axis, and they align their axes with those of their neighbours. There is order, but nobody leads.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'The colour shows the direction of the axis. Patches of one colour appear within a short time and then grow. Points where all colours meet are defects of the order.',
          'The nematic order rises while the polar order in the bar below stays close to zero, because half of the particles point one way and half the other.',
        ],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Show the defects', set: { 'view.colour': 'nematic' } },
          { label: 'Show the axes', set: { 'view.colour': 'axis' } },
          { label: 'Too much noise', set: { 'activity.Dr': 1.5 } },
          { label: 'Little noise', set: { 'activity.Dr': 0.05 } },
          { label: 'Rare reversals', set: { 'activity.tau': 20 } },
          { label: 'Polar activity, nematic alignment', set: { 'activity.kind': 'polar' } },
        ],
      },
    ],
    references: ['chate2006', 'marchetti2013'],
  },
};
