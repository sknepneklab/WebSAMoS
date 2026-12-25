export default {
  id: 'thomson',
  label: 'A crystal on a sphere (FIRE)',
  scene: {
    system: { space: 'sphere', particles: 400, packing: 0.8 },
    forces: { pair: 'none', coulomb: 1 },
    activity: { force: 0 },
    dynamics: { integrator: 'fire', dt: 0.001, stepsPerFrame: 5 },
    view: { colour: 'neighbours', directors: 'none', surface: 0.9, graph: 'force' },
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
        title: 'Things to try',
        tries: [
          { label: '12 charges', set: { 'system.space': 'sphere', 'system.particles': 12, 'system.packing': 0.8 } },
          { label: '32 charges', set: { 'system.space': 'sphere', 'system.particles': 32, 'system.packing': 0.8 } },
          { label: '400 charges', set: { 'system.space': 'sphere', 'system.particles': 400, 'system.packing': 0.8 } },
          { label: 'Another start', run: (app) => app.change('system', 'seed', 1 + Math.floor(Math.random() * 1e6 - 1)) },
          { label: 'On a torus', set: { 'system.space': 'torus', 'system.particles': 400, 'system.packing': 0.8 } },
          { label: 'On an ellipsoid', set: { 'system.space': 'ellipsoid', 'system.particles': 400, 'system.packing': 0.8 } },
        ],
        list: ['Twelve charges sit on the corners of an icosahedron, and everybody has five neighbours.', 'On a torus the sum of 6 − (number of neighbours) is 0, but the charges crowd on the outside, where they are far from each other.'],
      },
    ],
    references: ['bausch2003', 'bitzek2006'],
  },
};
