export default {
  id: 'bothways',
  label: 'Traffic both ways',
  scene: {
    system: { particles: 3000, packing: 0.3 },
    forces: { pair: 'none' },
    activity: { force: 1, Dr: 0.05 },
    alignment: { pair: 'nematic', J: 0.1, range: 2 },
    dynamics: { dt: 0.05, stepsPerFrame: 20 },
    view: { colour: 'axis', shape: 'arrows', graph: 'nematic' },
  },
  guide: {
    intro: 'Points that move forwards, as in the Vicsek model, but align like rods: they agree on an axis and not on a direction. Two that meet head-on are content, and pass.',
    sections: [
      {
        title: 'What to look for',
        body: [
          'After a time of about 200 there is one axis for all, like a road with traffic both ways. The nematic order is high, while the polar order stays low.',
          'Most neighbours go the same way, because those that go the other way are soon gone. Still, about every tenth neighbour is one that comes from ahead. With polar alignment there is none.',
        ],
        tries: [{ label: 'Show both ways', set: { 'view.colour': 'direction' } }, { label: 'Show the axes', set: { 'view.colour': 'axis' } }],
      },
      {
        title: 'Three kinds of flocks',
        body: ['What moves can be polar or nematic, and so can the alignment. The first one is the kind of Vicsek, and the last one is the active nematic of Chaté and others.'],
        tries: [
          { label: 'Polar, polar', set: { 'activity.kind': 'polar', 'activity.Dr': 0.1, 'alignment.pair': 'polar', 'view.colour': 'direction', 'view.graph': 'polar' } },
          { label: 'Polar, nematic', set: { 'activity.kind': 'polar', 'activity.Dr': 0.05, 'alignment.pair': 'nematic', 'view.colour': 'axis', 'view.graph': 'nematic' } },
          { label: 'Nematic, nematic', set: { 'activity.kind': 'nematic', 'activity.tau': 1, 'activity.Dr': 0.01, 'alignment.pair': 'nematic', 'view.colour': 'axis', 'view.graph': 'nematic' } },
        ],
        list: ['Particles of the last kind turn back at random, on average after a time of 1. They have no front, so they are drawn as bars. They only drift, so everything takes much longer, and they need less noise to order.'],
      },
      {
        title: 'Things to try',
        tries: [{ label: 'Too much noise', set: { 'activity.Dr': 0.3 } }, { label: 'Little noise', set: { 'activity.Dr': 0.05 } }],
        list: ['In much larger systems, Ginelli and others found dense bands that lie along the axis, and not across the motion like the bands of the Vicsek model.', 'The examples <b>Active nematic</b> and <b>Active rods</b> have particles that also need room.'],
      },
    ],
    references: ['ginelli2010', 'chate2006', 'chate2020'],
  },
};
