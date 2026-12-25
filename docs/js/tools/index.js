// The tools, in the order of the toolbar. To add one, write an object like those below and list it here.
//
// A tool is an object with
//   id, icon, label, key         how it appears in the toolbar, and its key on the keyboard
//   help                         what to do with it, shown while it is in use
//   moves                        optional; what dragging does: 'turn' or 'move'. Without it, what suits the space
//   click(p)                     the pointer went down and up in one place
//   start(p), drag(p), end(p)    optional; start returns true if the tool takes the drag, otherwise the picture moves
//   cancel()                     optional; returns true if there was something to give up
//   paint(ink, viewer)           optional; draws on the picture
// p has the place on screen (sx, sy), the number of the particle under the pointer or -1, and shift.

/** Click to select, drag to turn or move the picture. */
const look = (app) => ({
  id: 'look', icon: 'look', label: 'Select and look around', key: 'v',
  click(p) {
    if (p.shift && p.particle >= 0) {
      const chosen = new Set(app.selection);
      if (!chosen.delete(p.particle)) chosen.add(p.particle);
      app.select(chosen);
    } else app.select(p.particle >= 0 ? [p.particle] : []);
  },
});

const drags = (id, icon, label, key, moves, help) => (app) => ({ id, icon, label, key, moves, help, click: (p) => look(app).click(p) });

/** Select everything inside a loop drawn by hand. */
function lasso(app) {
  let curve = null, extend = false;
  return {
    id: 'lasso', icon: 'lasso', label: 'Select a region', key: 'l',
    help: 'Draw a loop around particles to select them, also those further back. Hold Shift to add to the selection.',
    start(p) {
      curve = [[p.sx, p.sy]];
      extend = p.shift;
      return true;
    },
    drag(p) { curve.push([p.sx, p.sy]); },
    end() {
      const found = app.viewer.inside(curve);
      curve = null;
      app.select(extend ? [...app.selection, ...found] : found);
    },
    click(p) {
      curve = null;
      look(app).click(p);
    },
    cancel() {
      const drawing = curve !== null;
      curve = null;
      return drawing;
    },
    paint(ink, viewer) {
      if (!curve || curve.length < 2) return;
      ink.beginPath();
      curve.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y));
      ink.closePath();
      ink.fillStyle = viewer.theme.ember(0.14);
      ink.fill();
      ink.strokeStyle = viewer.theme.ink(0.9);
      ink.lineWidth = 1.5;
      ink.setLineDash([5, 4]);
      ink.stroke();
    },
  };
}

/** One click puts a particle into a set or takes it out. */
const marks = (id, icon, label, key, what, help) => (app) => ({
  id, icon, label, key, help,
  click(p) { if (p.particle >= 0) app.mark(what, [p.particle]); },
});

const all = [
  look, lasso, null,
  drags('turn', 'turn', 'Turn', 'r', 'turn', 'Drag to turn the picture. Shift or the right button moves it instead.'),
  drags('move', 'move', 'Move', 'm', 'move', 'Drag to move the picture. Shift or the right button turns it instead.'),
  null,
  marks('track', 'track', 'Track', 't', 'tracked', 'Click particles to see their paths. Click again to stop.'),
  marks('label', 'label', 'Label', 'n', 'labelled', 'Click particles to see their numbers. Click again to remove them.'),
  marks('hide', 'hide', 'Hide', 'h', 'hidden', 'Click particles to hide them. The Display tab brings them back.'),
];
export const makeTools = (app) => all.map((make) => make && make(app));
