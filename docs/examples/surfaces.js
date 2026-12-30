const on = (label, space, more = {}) => ({ label, set: { 'system.space': space, ...more } });
/** Particles that go both ways, drawn as bars on a surface with the colours of its curvature */
const nematic = (label, space, more = {}) => on(label, space, {
  ...more, 'system.packing': 0.8, 'activity.kind': 'nematic', 'activity.tau': 2, 'alignment.pair': 'nematic',
  'view.colour': 'nematic', 'view.shape': 'arrows', 'view.size': 0.8, 'view.surfaceColour': 'gauss', 'view.surface': 1, 'view.grid': false,
});

export default {
  id: 'surfaces',
  label: 'Curved surfaces',
  scene: {
    system: { space: 'torus', particles: 1200, packing: 0.6 },
    forces: { pair: 'soft', k: 20 },
    activity: { force: 1, Dr: 0.02 },
    alignment: { pair: 'polar', J: 1, range: 1.5 },
    dynamics: { dt: 0.005, stepsPerFrame: 20 },
    view: { colour: 'direction', surface: 0.6 },
  },
  guide: {
    intro: 'The same swarm on different surfaces. The shape alone decides where it flows, where it gets dense and where it stays away.',
    sections: [
      {
        title: 'Closed surfaces',
        tries: [on('Torus', 'torus'), on('Sphere', 'sphere'), on('Ellipsoid', 'ellipsoid', { 'system.axisY': 1, 'system.axisZ': 1.6 }), on('Flat ellipsoid', 'ellipsoid', { 'system.axisY': 1, 'system.axisZ': 0.5 }), on('Peanut', 'peanut')],
        body: ['On the torus the swarm can circle without any point where the flow must stop. On the sphere, the ellipsoid and the peanut there have to be such points.'],
      },
      {
        title: 'Surfaces that go on',
        tries: [on('Hourglass', 'hourglass'), on('Cylinder', 'cylinder'), on('Bump', 'bump'), on('Gyroid', 'gyroid')],
        body: ['These continue through the periodic boundary: what leaves at one side comes back at the other.'],
      },
      {
        title: 'A surface with a rim',
        tries: [on('Saddle', 'saddle', { 'system.bend': 1 }), on('Steep saddle', 'saddle', { 'system.bend': 1.6 })],
        body: ['Lines that start side by side come apart on a saddle. At the rim, particles are reflected.'],
      },
      {
        title: 'Curvature',
        tries: [
          { label: 'Gaussian curvature', set: { 'view.surfaceColour': 'gauss', 'view.surface': 1, 'view.size': 0.6 } },
          { label: 'Mean curvature', set: { 'view.surfaceColour': 'mean', 'view.surface': 1, 'view.size': 0.6 } },
          { label: 'One colour', set: { 'view.surfaceColour': 'plain', 'view.surface': 0.6, 'view.size': 1 } },
        ],
        body: ['These buttons colour the surface and draw the particles smaller, so that more of it can be seen. The Gaussian curvature is positive on a dome or in a bowl and negative on a saddle. The mean curvature tells a bulge from a hollow. Both choices are also on the <b>Display</b> tab.'],
      },
      {
        title: 'Where the defects go',
        tries: [
          nematic('On an ellipsoid', 'ellipsoid', { 'system.axisY': 1, 'system.axisZ': 2.5 }), nematic('On a peanut', 'peanut'), nematic('On a torus', 'torus'),
          { label: 'The polar swarm again', set: {
            'system.space': 'torus', 'system.packing': 0.6, 'system.axisZ': 1.6, 'activity.kind': 'polar', 'alignment.pair': 'polar',
            'view.colour': 'direction', 'view.shape': 'balls', 'view.size': 1, 'view.surfaceColour': 'plain', 'view.surface': 0.6, 'view.grid': true,
          } },
        ],
        body: ['These particles go back and forth, and neighbours take the same axis. On an ellipsoid or a peanut they cannot agree everywhere. At a few points the order breaks down, and the bars there are dark. These defects sit near the ends, where the Gaussian curvature is largest.'],
        list: ['On a torus the axes can agree all the way round. The defects of the start meet and vanish.'],
      },
      {
        title: 'Things to try',
        tries: [
          { label: 'Without alignment', set: { 'alignment.pair': 'none' } },
          { label: 'With alignment', set: { 'alignment.pair': 'polar' } },
          { label: 'One particle on its own', set: { 'system.particles': 10, 'system.packing': 0.01, 'activity.Dr': 0, 'alignment.pair': 'none', 'view.trails': 'all', 'view.memory': 1000 } },
          { label: 'The swarm again', set: { 'system.particles': 1200, 'system.packing': 0.6, 'activity.Dr': 0.02, 'alignment.pair': 'polar', 'view.trails': 'chosen', 'view.memory': 100 } },
        ],
        list: ['A particle on its own that never turns follows a geodesic, the straightest line on the surface.', 'The <b>System</b> tab has the measures of each surface.'],
      },
    ],
    references: ['sknepnek2015', 'bowick2009', 'alaimo2017', 'ellis2018'],
  },
};
