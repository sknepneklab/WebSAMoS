// The paper measures lengths in units of the range r0, which is 2 diameters here, and draws the noise from an interval of
// the width η, which is 2π times the η of SAMoS. Its N = 300 particles have the speed 0.03 in boxes of the sides 25, 7 and 5.
const paper = (label, side, width) => ({
  label, set: {
    'system.particles': 300, 'system.packing': +((300 * Math.PI) / 4 / (2 * side) ** 2).toPrecision(4), 'dynamics.speed': 0.06, 'dynamics.noise': +(width / (2 * Math.PI)).toPrecision(4),
    'dynamics.stepsPerFrame': 1,
  },
});
const noise = (label, value) => ({ label, set: { 'dynamics.noise': value } });

export default {
  id: 'vicsek',
  label: 'The Vicsek model',
  scene: {
    system: { particles: 2000, packing: 0.4 },
    forces: { pair: 'none' },
    alignment: { range: 2 },
    dynamics: { integrator: 'vicsek', dt: 1, speed: 0.3, noise: 0.2, stepsPerFrame: 1 },
    view: { colour: 'direction', shape: 'arrows', graph: 'polar' },
  },
  guide: {
    intro: 'The model from 1995 that started the field. The particles are points with one rule: go where your neighbours go on average, and make a small mistake. They have no leader and feel no forces, and still they all end up going the same way.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'At first every colour is there, which means every direction. Groups form within a few steps, meet, and take over the direction of the larger one. In the end one colour is left. Which one is a matter of chance.',
          'Nothing pushes the particles apart, so they pass through each other. Each one is only the point in the middle of its arrow. It sees its neighbours up to a distance of 2, and the box has sides of 63.',
        ],
        tries: [{ label: 'Start again', run: (app) => app.reset() }, { label: 'Another seed', run: (app) => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1)) }],
      },
      {
        title: 'Noise against order',
        body: ['The noise <i>η</i> goes from 0 to 1. At 1 the new direction has nothing to do with the old one. Watch the polar order when you change it:'],
        tries: [noise('Hardly any', 0.05), noise('Little', 0.2), noise('Near the limit', 0.4), noise('Too much', 0.7)],
        list: ['Order breaks down between <i>η</i> = 0.3 and 0.5. With fewer particles per area it happens at a lower noise. The slider is on the tab <b>Forces and activity</b>.', 'Close to the limit, large systems break up into <b>travelling bands</b>, which have their own example.'],
      },
      {
        title: 'The pictures of the paper',
        body: ['Figure 1 of the paper has 300 particles in three boxes. Here they are with the same density, noise and speed:'],
        tries: [paper('Few, little noise', 25, 0.1), paper('Many, much noise', 7, 2), paper('Many, little noise', 5, 0.1),
          { label: 'As at the start', set: { 'system.particles': 2000, 'system.packing': 0.4, 'dynamics.speed': 0.3, 'dynamics.noise': 0.2, 'dynamics.stepsPerFrame': 1 } }],
        list: ['<b>Few, little noise:</b> groups form, and each goes its own way. The paper stops there. After some 1000 steps they have all met, and go the same way.', '<b>Many, much noise:</b> directions keep changing, but neighbours have something in common. The polar order settles at about 0.8.', '<b>Many, little noise:</b> soon all go the same way.', 'One detail differs: in the paper particles make their step in the old direction and then turn. SAMoS turns them first. Near the limit this makes the order weaker; elsewhere it hardly matters.'],
      },
    ],
    references: ['vicsek1995', 'gregoire2004', 'chate2020'],
  },
};
