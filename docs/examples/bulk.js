export default {
  id: 'bulk',
  label: 'A flock in three dimensions',
  scene: {
    system: { space: 'bulk', particles: 2000, packing: 0.2 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, Dr: 0.1 },
    alignment: { pair: 'polar', J: 1, range: 1.5 },
    dynamics: { dt: 0.005, stepsPerFrame: 10 },
    view: { colour: 'direction', graph: 'polar' },
  },
  guide: {
    intro: 'Particles in a periodic box that move, turn and align in all three dimensions.',
    sections: [
      {
        title: 'What to look for',
        body: ['The colour shows the direction. In a time of about 20 a mixture of all colours becomes a single one, and the polar order rises close to 1. The way the flock takes is a matter of chance.'],
        tries: [{ label: 'Start again', run: (app) => app.reset() }, { label: 'Another flock', run: (app) => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1)) }],
      },
      {
        title: 'Looking inside',
        tries: [
          { label: 'Transparent', set: { 'view.opacity': 0.25 } },
          { label: 'Only a slice', set: { 'view.opacity': 1, 'view.slice': 'z', 'view.cutLow': 0.4, 'view.cutHigh': 0.6 } },
          { label: 'Small, with paths', set: { 'view.opacity': 1, 'view.slice': 'none', 'view.size': 0.3, 'view.trails': 'all', 'view.memory': 30 } },
          { label: 'Everything', set: { 'view.opacity': 1, 'view.slice': 'none', 'view.size': 1, 'view.trails': 'chosen' } },
        ],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Too much noise', set: { 'activity.Dr': 3 } },
          { label: 'Little noise', set: { 'activity.Dr': 0.1 } },
          { label: 'No alignment', set: { 'alignment.pair': 'none' } },
          { label: 'Nematic', set: { 'activity.kind': 'nematic', 'alignment.pair': 'nematic', 'view.colour': 'axis', 'view.graph': 'nematic' } },
          { label: 'Polar', set: { 'activity.kind': 'polar', 'alignment.pair': 'polar', 'view.colour': 'direction', 'view.graph': 'polar' } },
        ],
      },
    ],
    references: ['vicsek1995', 'marchetti2013', 'stenhammar2014'],
  },
};
