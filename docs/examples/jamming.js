const jammed = { 'system.space': 'disc', 'system.packing': 0.95, 'activity.force': 0.0125, 'dynamics.stepsPerFrame': 30 };
const liquid = { ...jammed, 'dynamics.stepsPerFrame': 200 };

export default {
  id: 'jamming',
  label: 'Active jamming',
  scene: {
    system: { space: 'disc', particles: 1000, packing: 0.95, spread: 0.2 },
    forces: { pair: 'soft', k: 10 },
    activity: { force: 0.0125, Dr: 0.005 },
    alignment: { self: 'polar', tau: 1, normalise: true },
    dynamics: { dt: 0.01, stepsPerFrame: 30 },
    view: { colour: 'direction', opacity: 0.35, caps: false, directors: true, velocities: true, graph: 'msd' },
  },
  guide: {
    intro: 'Soft particles fill a round box. Each one pushes itself, and it turns to where it is really going. This is the model of Henkes, Fily and Marchetti (below), with their numbers.',
    sections: [
      {
        title: 'Jammed, but not at rest',
        body: [
          'No particle gets away from its neighbours. Still, the whole packing swings back and forth, once in a time of about 25. The red arrows show the velocities and the dark ones the directors, which follow the velocities.',
          'The pattern is made of the softest vibrations of the packing, those that need the least force. Weaker self-propulsion makes the motion smaller, but not slower.',
          'At first some particles still find better places. After a time of about 200, start the measurement again. In the graph the displacement then goes up and down and stays near 0.01.',
        ],
        tries: [
          { label: 'Jammed', set: jammed },
          { label: 'Measure from now on', run: (app) => app.measureAgain() },
          { label: 'Push less', set: { ...jammed, 'activity.force': 0.005 } },
          { label: 'Fewer particles swing faster', set: { ...jammed, 'system.particles': 300 } },
        ],
      },
      {
        title: 'Let it flow',
        body: ['With more room, or with a stronger push, particles pass each other, and the displacement grows without end. For a weak push this begins below a packing fraction of about 0.84, where a packing of soft discs that do not push themselves also stops being rigid.'],
        tries: [
          { label: 'More room', set: { ...liquid, 'system.packing': 0.6 } },
          { label: 'Just below jamming', set: { ...liquid, 'system.packing': 0.8 } },
          { label: 'Push hard', set: { ...jammed, 'activity.force': 0.2 } },
          { label: 'No wall', set: { ...liquid, 'system.space': 'plane' } },
        ],
      },
      {
        title: 'What to show',
        tries: [
          { label: 'Both arrows', set: { 'view.directors': true, 'view.velocities': true, 'view.opacity': 0.35 }, start: false },
          { label: 'Velocities only', set: { 'view.directors': false, 'view.velocities': true, 'view.opacity': 0.35 }, start: false },
          { label: 'Directors only', set: { 'view.directors': true, 'view.velocities': false, 'view.opacity': 0.35 }, start: false },
          { label: 'Solid particles', set: { 'view.directors': false, 'view.velocities': false, 'view.opacity': 1 }, start: false },
        ],
      },
      {
        title: 'Good to know',
        list: [
          'The buttons at the right of the picture switch both kinds of arrows on and off and set the opacity, also in all other examples.',
          'Without a wall nothing holds the packing back. The softest motion is then the one of all particles together, and they move as one.',
          'The wall is a row of particles that never move. The paper measures lengths in radii and this page in diameters, so its speed 0.025 is 0.0125 here.',
          'In the paper a particle turns in proportion to the angle between its director and its velocity. SAMoS uses the sine of this angle, which is nearly the same for small angles.',
        ],
      },
    ],
    references: ['henkes2011'],
  },
};
