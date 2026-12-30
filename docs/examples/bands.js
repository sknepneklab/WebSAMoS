const noise = (label, value) => ({ label, set: { 'dynamics.noise': value } });

export default {
  id: 'bands',
  label: 'Travelling bands',
  scene: {
    system: { particles: 4000, packing: 0.255, aspect: 5 },
    forces: { pair: 'none' },
    alignment: { range: 2 },
    dynamics: { integrator: 'vicsek', dt: 1, speed: 1, noise: 0.4, stepsPerFrame: 2 },
    view: { colour: 'direction', shape: 'arrows', caps: false, graph: 'polar' },
  },
  guide: {
    intro: 'The Vicsek model close to the noise at which order is lost. The flock does not become a little less ordered everywhere. It splits into dense bands that march through a thin crowd without any order.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'After some hundred steps, or up to two thousand if chance is against it, a band is clear to see. It lies <b>across</b> its direction of motion. Its front is steep, and it fades out behind.',
          'The band lives on the crowd in front of it: it collects particles there, aligns them, and loses others at its back. More particles make more alignment, and more alignment keeps particles together.',
          'Because of the bands, order sets in with a jump. It took almost ten years to see this, because the bands need large systems.',
        ],
      },
      {
        title: 'Things to try',
        tries: [noise('Less noise', 0.2), noise('Bands', 0.4), noise('Too much noise', 0.6),
          { label: 'Only the density', set: { 'view.shape': 'balls', 'view.colour': 'plain', 'view.opacity': 0.3 } }, { label: 'Directions', set: { 'view.shape': 'arrows', 'view.colour': 'direction', 'view.opacity': 1 } },
          { label: 'A small system', set: { 'system.particles': 500, 'system.aspect': 1 } }, { label: 'A large one', set: { 'system.particles': 4000, 'system.aspect': 5 } }],
        list: ['With less noise more particles go along, also between the dense parts. The contrast gets weaker, and the order higher.', 'With too much noise the particles are spread evenly.', 'In a small box there is no room for a thin crowd between two fronts, so there is no band.'],
      },
    ],
    references: ['gregoire2004', 'chate2008', 'solon2015'],
  },
};
