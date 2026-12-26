export default {
  id: 'rods',
  label: 'Active rods',
  scene: {
    system: { particles: 1000, packing: 0.4 },
    rods: { length: 6 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, tau: 5, Dr: 0.01 },
    dynamics: { dt: 0.002, stepsPerFrame: 20 },
    view: { colour: 'direction', arrows: 2, graph: 'cluster' },
  },
  guide: {
    intro: 'These particles are rods, and each pushes itself along its axis. No rule tells them to align. Their shape does it: a rod that runs into another one is turned until it lies along it.',
    sections: [
      {
        title: 'Polar rods',
        body: [
          'A polar rod always moves with its marked end ahead. Rods that meet and point the same way stay together, others slide past each other. After a time of about 20 there are clusters whose rods point the same way, so that a cluster moves as one until it runs into another.',
          'The rods are soft. If many of them push from behind, those in front are squeezed.',
        ],
        tries: [
          { label: 'Polar rods', set: { 'rods.length': 6, 'system.packing': 0.4, 'activity.force': 1, 'activity.kind': 'polar', 'view.colour': 'direction' } },
          { label: 'Round particles', set: { 'rods.length': 1 } },
          { label: 'Longer rods', set: { 'rods.length': 9 } },
        ],
      },
      {
        title: 'Nematic rods',
        body: [
          'A nematic rod goes back and forth along its axis. Here it reverses after a time of 5 on average. The rods still turn along each other, but their company does not last, and at the same density there are no large clusters.',
          'If they are packed densely, they form patches with a common axis. The colour now shows the axis. Where all colours meet, the order has a defect. Neighbours have the same axis, but every other one points the opposite way.',
        ],
        tries: [
          { label: 'Nematic rods', set: { 'rods.length': 6, 'system.packing': 0.4, 'activity.force': 1, 'activity.kind': 'nematic', 'activity.tau': 5, 'view.colour': 'axis' } },
          { label: 'Densely packed', set: { 'rods.length': 6, 'system.packing': 0.8, 'activity.force': 1, 'activity.kind': 'nematic', 'activity.tau': 5, 'view.colour': 'axis' } },
          { label: 'Rare reversals', set: { 'activity.kind': 'nematic', 'activity.tau': 50 } },
        ],
      },
      {
        title: 'Look closer',
        body: ['Colour the rods by how they lie to their neighbours. Parallel ones and opposite ones get different colours in the first picture and the same colour in the second.'],
        tries: [
          { label: 'Do neighbours point the same way?', set: { 'view.colour': 'order' } },
          { label: 'Do they have the same axis?', set: { 'view.colour': 'nematic' } },
        ],
      },
    ],
    references: ['peruani2006', 'bar2020'],
  },
};
