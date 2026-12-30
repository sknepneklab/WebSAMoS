/** Smaller particles on a surface with the colours of its curvature */
const curved = (label, space, more = {}) => ({ label, set: { 'system.space': space, 'system.particles': 400, 'system.packing': 0.8, ...more, 'view.surfaceColour': 'gauss', 'view.surface': 1, 'view.size': 0.6 } });

export default {
  id: 'thomson',
  label: 'A crystal on a sphere (FIRE)',
  scene: {
    system: { space: 'sphere', particles: 400, packing: 0.8 },
    forces: { pair: 'none', coulomb: 1 },
    activity: { force: 0 },
    dynamics: { integrator: 'fire', dt: 0.001, stepsPerFrame: 5 },
    view: { colour: 'neighbours', caps: false, surface: 0.9, graph: 'force' },
  },
  guide: {
    intro: 'Equal charges on a sphere look for the best places. Thomson asked in 1904 what the best places are. FIRE finds a good answer, not always the best one.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'Press <b>Run</b>. The largest force falls by many orders of magnitude, and the run stops by itself when a minimum of the energy is found.',
          'Most particles have six neighbours, as in a flat crystal. But a sphere cannot be covered with hexagons alone: the sum of 6 − (number of neighbours) over all particles is always 12. There must be at least twelve particles with five neighbours.',
          'With many particles there are more fives, and just as many sevens to make up for them. They sit in short lines around the twelve places, which are called scars.',
        ],
      },
      {
        title: 'Defects and curvature',
        tries: [
          curved('A torus', 'torus'), curved('A long ellipsoid', 'ellipsoid', { 'system.axisY': 1, 'system.axisZ': 3 }), curved('A peanut', 'peanut'),
          { label: 'Without these colours', set: { 'view.surfaceColour': 'plain', 'view.surface': 0.9, 'view.size': 1 } },
        ],
        body: ['Fives and sevens are the defects of this crystal. Here the surface has the colour of its Gaussian curvature. Press <b>Run</b> and see where the defects go: fives to places that are curved like a dome, sevens more often to places like a saddle.'],
        list: ['On the torus about nine of ten fives end up on the outside, where the curvature is positive.', 'On the long ellipsoid fives are most frequent near the two ends.'],
      },
      {
        title: 'Things to try',
        tries: [
          { label: '12 charges', set: { 'system.space': 'sphere', 'system.particles': 12, 'system.packing': 0.8 } },
          { label: '32 charges', set: { 'system.space': 'sphere', 'system.particles': 32, 'system.packing': 0.8 } },
          { label: '400 charges', set: { 'system.space': 'sphere', 'system.particles': 400, 'system.packing': 0.8 } },
          { label: 'Another start', run: (app) => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1)) },
          { label: 'On a torus', set: { 'system.space': 'torus', 'system.particles': 400, 'system.packing': 0.8 } },
          { label: 'On an ellipsoid', set: { 'system.space': 'ellipsoid', 'system.axisY': 1, 'system.axisZ': 1.6, 'system.particles': 400, 'system.packing': 0.8 } },
        ],
        list: ['Twelve charges sit on the corners of an icosahedron, and everybody has five neighbours.', 'On a torus the sum of 6 − (number of neighbours) is 0, but the charges crowd on the outside, where they are far from each other.'],
      },
    ],
    references: ['bausch2003', 'bowick2004', 'vitelli2006', 'bitzek2006'],
  },
};
