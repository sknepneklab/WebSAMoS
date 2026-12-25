export default {
  id: 'sediment',
  label: 'Swimming against gravity',
  scene: {
    system: { space: 'slab', particles: 1500, packing: 0.12, thickness: 1.5 },
    forces: { pair: 'soft', k: 50, gravity: 0.3 },
    activity: { force: 1, Dr: 0.3 },
    dynamics: { dt: 0.002, stepsPerFrame: 40 },
    view: { colour: 'height', directors: 'mark' },
  },
  guide: {
    intro: 'Active particles that are heavier than the liquid, between two walls. They sink, but those that happen to point upwards swim away from the bottom.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'After a time of about 100 there is a dense layer at the bottom and an atmosphere above it that gets thinner with height, as if the particles were hot. The more persistent they are, the higher they get.',
          'The <b>Analysis</b> tab shows how the heights are distributed.',
        ],
        tries: [{ label: 'Look from the front', look: 'front' }, { label: 'Look from above and aside', look: 'slanted' }],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Switch gravity off', set: { 'forces.gravity': 0 } },
          { label: 'Light', set: { 'forces.gravity': 0.3, 'activity.force': 1 } },
          { label: 'Heavier than they can swim', set: { 'forces.gravity': 1.5 } },
          { label: 'Passive and cold', set: { 'activity.force': 0, 'dynamics.temperature': 0 } },
          { label: 'Passive and warm', set: { 'activity.force': 0, 'dynamics.temperature': 0.55, 'forces.gravity': 0.3 } },
          { label: 'Active', set: { 'activity.force': 1, 'dynamics.temperature': 0, 'forces.gravity': 0.3 } },
        ],
        list: ['On its own and without gravity, an active particle spreads over long times like a passive one with the temperature <i>v</i><sub>0</sub>²/(6<i>D</i><sub>r</sub>) ≈ 0.55 (for <i>μ</i> = 1). Compare <b>Active</b> and <b>Passive and warm</b>: here the active ones stay lower. They are not simply hot, because they sink and meet others before they have turned many times.'],
      },
    ],
    references: ['palacci2010'],
  },
};
