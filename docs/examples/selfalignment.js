export default {
  id: 'selfalignment',
  label: 'Moving together without talking',
  scene: {
    system: { particles: 800, packing: 0.9, spread: 0.15 },
    forces: { pair: 'soft', k: 10 },
    activity: { force: 0.5, Dr: 0.05 },
    alignment: { self: 'polar', tau: 1, normalise: true },
    dynamics: { dt: 0.01, stepsPerFrame: 25 },
    view: { colour: 'direction', graph: 'polar' },
  },
  guide: {
    intro: 'No particle knows where its neighbours are heading. Each one only turns to where it is really going. In a dense crowd this is enough for all of them to move as one.',
    sections: [
      {
        title: 'What to look for',
        body: ['Neighbours push a particle aside, and it gives in: its direction follows its velocity within the time <i>τ</i>. At first, patches move in different directions. They merge, and after a time of about 100 the polar order is close to 1.'],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Without self-alignment', set: { 'alignment.self': 'none' } },
          { label: 'With self-alignment', set: { 'alignment.self': 'polar', 'alignment.tau': 1 } },
          { label: 'Slow to give in', set: { 'alignment.self': 'polar', 'alignment.tau': 20 } },
          { label: 'Dilute', set: { 'system.packing': 0.3 } },
          { label: 'Dense', set: { 'system.packing': 0.9 } },
          { label: 'Align with neighbours instead', set: { 'alignment.self': 'none', 'alignment.pair': 'polar', 'alignment.J': 1 } },
        ],
      },
    ],
    references: ['henkes2011', 'vicsek1995'],
  },
};
