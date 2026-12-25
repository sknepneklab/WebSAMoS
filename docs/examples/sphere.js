export default {
  id: 'sphere',
  label: 'Swarm on a sphere',
  scene: {
    system: { space: 'sphere', particles: 1500, packing: 0.8 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, Dr: 0.005 },
    alignment: { pair: 'polar', J: 1, range: 1.3 },
    dynamics: { dt: 0.005, stepsPerFrame: 20 },
    view: { colour: 'force', directors: 'mark', graph: 'rotation', surface: 0.6 },
  },
  guide: {
    intro: 'Particles that align with their neighbours and cannot leave a sphere. They all want to go the same way, but on a sphere there is no “same way”.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'Within a time of about 50 the swarm circles around one axis. Where the axis meets the sphere there is nothing to follow, so a flow on a sphere must have two such points.',
          'Every particle would like to go straight on, along a great circle. That pushes the swarm towards the equator, where it becomes a dense band. The poles become empty.',
        ],
        tries: [{ label: 'Look down from above', look: 'top' }, { label: 'Look from the side', look: 'front' }],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Push harder', set: { 'activity.force': 2 } },
          { label: 'Push gently', set: { 'activity.force': 0.2 } },
          { label: 'No alignment', set: { 'alignment.pair': 'none' } },
          { label: 'Nematic instead of polar', set: { 'activity.kind': 'nematic', 'activity.tau': 2, 'activity.Dr': 0.02, 'alignment.pair': 'nematic', 'alignment.range': 1.5, 'view.colour': 'nematic', 'view.graph': 'none' } },
          { label: 'Polar again', set: { 'activity.kind': 'polar', 'activity.force': 1, 'activity.Dr': 0.005, 'alignment.pair': 'polar', 'alignment.range': 1.3, 'view.colour': 'force', 'view.graph': 'rotation' } },
        ],
        list: ['With nematic particles the order breaks down at a few points. On a sphere these defects cannot be avoided.', 'The axis of the swarm depends on chance. Choose another seed on the <b>System</b> tab to see another one.'],
      },
    ],
    references: ['sknepnek2015', 'henkes2018'],
  },
};
