const on = (label, space, more = {}) => ({ label, set: { 'system.space': space, ...more } });

export default {
  id: 'curved',
  label: 'Vicsek on curved surfaces',
  scene: {
    system: { space: 'torus', particles: 1500, packing: 0.3 },
    forces: { pair: 'none' },
    alignment: { range: 2 },
    dynamics: { integrator: 'vicsek', dt: 1, speed: 0.6, noise: 0.1, stepsPerFrame: 1 },
    view: { colour: 'direction', shape: 'arrows', surface: 0.6, graph: 'rotation' },
  },
  guide: {
    intro: 'What does a curved surface add to the Vicsek model? To be honest, not much. The surface tells the flock where to go, and that is the end of the story.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'On the torus the swarm soon circles around the outside, and there it stays. Try as many seeds as you like: only the sense of rotation is left to chance.',
          'A flock goes straight on, so it follows the straightest lines of the surface. Lines that start side by side come together where the surface is curved like a ball, as on the outside of the torus. The particles have no size, so nothing stops them from crowding there: they lie on top of each other, on less than a third of the surface.',
        ],
        tries: [{ label: 'Another seed', run: (app) => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1)) }, { label: 'From above', look: 'top' }, { label: 'From the side', look: 'front' }],
      },
      {
        title: 'The same on other surfaces',
        tries: [on('Torus', 'torus'), on('Sphere', 'sphere'), on('Ellipsoid', 'ellipsoid', { 'system.axisY': 1, 'system.axisZ': 1.6 }), on('Peanut', 'peanut'), on('Hourglass', 'hourglass'), on('Saddle', 'saddle', { 'system.bend': 1 }), on('Flat', 'plane')],
        list: ['On the sphere the swarm circles around an axis of its choice, in a few clumps.', 'On the saddle it gathers at the rim.'],
      },
      {
        title: 'What is missing',
        body: ['Give the particles a body. They push each other back to where the surface is empty, and only this contest between moving straight and needing room makes curved surfaces interesting:'],
        tries: [
          { label: 'With a body', set: { 'forces.pair': 'soft', 'forces.k': 5, 'dynamics.dt': 0.02, 'dynamics.noise': 0.7, 'dynamics.stepsPerFrame': 50, 'view.shape': 'balls' } },
          { label: 'As points', set: { 'forces.pair': 'none', 'dynamics.dt': 1, 'dynamics.noise': 0.1, 'dynamics.stepsPerFrame': 1, 'view.shape': 'arrows' } },
        ],
        list: ['The examples <b>Swarm on a sphere</b> and <b>Curved surfaces</b> show what comes out of it.'],
      },
    ],
    references: ['sknepnek2015', 'shankar2017', 'vicsek1995'],
  },
};
