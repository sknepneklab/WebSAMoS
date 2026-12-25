const on = (label, space, more = {}) => ({ label, set: { 'system.space': space, ...more } });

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
    references: ['sknepnek2015'],
  },
};
