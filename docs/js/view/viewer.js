// The picture of the particles: two canvases on top of each other, and the pointer.
//
// WebGL draws everything that has a place in space. A 2D canvas above it holds labels, the selection and whatever the
// current tool wants to show.

import { freeSpeed, isVicsek } from '../scene.js';
import { SURFACES } from '../surfaces.js';
import { Camera, VIEWS } from './camera.js';
import { ColourScale, axesColour, chainColour, pack, paintSurface, shownQuantity, unpack, usesAxesColours } from './colour.js';
import { Painter } from './gl.js';
import { Trails } from './trails.js';

const COPY_FADE = 0.62;            // how far periodic copies fade into the background
const MOST_LABELS = 1500;
// Particles drawn as arrows: length and size of the head in diameters if there is room, and the least length on the screen in pixels
const DART = { length: 1.4, head: 0.42, least: 9 };
const TURN = 2 * Math.PI, DEGREES = 360 / TURN;
const HERE = [{ x: 0, y: 0, fade: 0 }];

export class Viewer {
  constructor(stage, app) {
    this.stage = stage;
    this.app = app;
    this.base = stage.querySelector('#particleCanvas');
    this.over = stage.querySelector('#overlayCanvas');
    this.ink = this.over.getContext('2d');
    this.painter = new Painter(this.base);
    this.camera = new Camera();
    this.scale = new ColourScale();
    this.trails = new Trails();
    this.pieces = { opaque: {}, clear: {}, bonds: {}, bonds2: {}, directors: {}, velocities: {}, trails: {} };       // instances for the painter
    this.shown = new Int32Array(0);
    this.numShown = 0;
    this.darts = false;                                // are particles drawn as arrows?
    this.grown = 1;                                    // how much larger they are drawn than they are
    this.pointer = null;
    this.fresh = false;
    this.stale = true;                                 // colours have to be found again
    this.fps = NaN;
    this.painter.onrestore = () => {
      this.painter.setSheet(this.fixed?.mesh);
      this.paintedAs = null;
      this.recolour();
    };
    this.readTheme();
    new ResizeObserver(() => this.#resize()).observe(stage);
    this.#listen();
  }

  // ------------------------------------------------------------ appearance

  readTheme() {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const css = getComputedStyle(document.documentElement);
    const read = (name) => {
      probe.fillStyle = '#000';
      probe.fillStyle = css.getPropertyValue(name).trim();
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const { background } = this.app.scene.view, text = (rgb, a = 1) => `rgba(${rgb.join(', ')}, ${a})`;
    let [paper, ink] = ['--paper', '--fg-1'].map(read);
    const [ember, tint, velocity, wall, ...types] = ['--ember', '--surface-tint', '--velocity', '--wall', '--particle-1', '--particle-2'].map(read);
    if (background !== 'paper') [paper, ink] = background === 'white' ? [[255, 255, 255], [26, 31, 46]] : [[0, 0, 0], [238, 238, 232]];
    this.dark = paper[0] + paper[1] + paper[2] < 380;
    const part = (rgb) => rgb.map((v) => v / 255);
    this.theme = {
      paperParts: part(paper), inkParts: part(ink), tint: part(tint), velocity: part(velocity), wall: pack(...wall), inkPacked: pack(...ink), types: types.map((c) => pack(...c)),
      ink: (a) => text(ink, a), ember: (a) => text(ember, a), fast: (a) => text(velocity, a), paper: (a) => text(paper, a),
    };
    this.themeFor = background;
    this.recolour();
  }

  recolour() {
    this.stale = true;
    this.invalidate();
  }

  #setSize() {
    for (const canvas of [this.base, this.over]) {
      canvas.width = Math.max(1, Math.round(this.camera.width * this.ratio));
      canvas.height = Math.max(1, Math.round(this.camera.height * this.ratio));
    }
  }

  #resize() {
    const { width, height } = this.stage.getBoundingClientRect(), zoom = this.camera.scale / this.camera.fitted;
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.camera.resize(width, height);
    this.#setSize();
    if (this.fixed && this.camera.following) this.fit();
    else if (this.fixed && !(zoom > 0)) this.fit();
    this.#draw();                                  // at once: changing the size has emptied the canvases
  }

  fit() {
    if (!this.fixed) return;
    const margin = this.fixed.flat ? 0.05 : 0.07, { camera } = this;
    const fit = (covered) => { camera.fit(this.outline, margin, covered); return camera.scale; };
    const tools = document.getElementById('toolbar').offsetWidth + 2;                 // one column, or two in a low window
    const beside = { right: tools }, above = { right: tools, bottom: 0 }, card = this.card?.getBoundingClientRect();
    if (card?.width > 0) {                            // a card lies on the picture: next to it or above it, wherever there is more room
      const stage = this.over.getBoundingClientRect(), atRight = stage.right - card.right < 60;
      beside.right = atRight ? stage.right - card.left : 0.9 * stage.width;
      above.bottom = stage.bottom - card.top;
    }
    if (fit(above) < fit(beside)) fit(beside);
    else fit(above);
    this.invalidate();
    this.app.emit('view');
  }

  /** Look from a certain side: 'top', 'front', 'side' or 'slanted'. */
  lookFrom(name) {
    this.camera.axes = [...VIEWS[name]];
    this.fit();
  }

  /** Tell which card covers a part of the picture. */
  cover(card) {
    this.card = card;
    if (this.camera.following) this.fit();
  }

  // ---------------------------------------------------------------- frames

  show(frame) {
    if (frame.fixed) this.#begin(frame.fixed);
    const later = frame.status.time > (this.frame?.status.time ?? -1) || frame.fixed;
    this.frame = frame;
    this.positions = frame.positions;
    this.#watch();
    if (later) this.trails.add(frame.positions);
    if (this.app.followed >= 0) this.camera.target = [...frame.positions.subarray(3 * this.app.followed, 3 * this.app.followed + 3)];
    this.fresh = true;
    this.recolour();
  }

  /** A new system. */
  #begin(fixed) {
    const before = this.fixed;
    this.fixed = fixed;
    this.N = fixed.radii.length;
    // Arrows are not longer than the mean distance between particles, unless they stand for rods.
    this.dart = Math.min(1, fixed.lines ? 1 : (fixed.area ? Math.sqrt(fixed.area / this.N) : Math.cbrt(fixed.volume / this.N)) / DART.length);
    this.trails.clear();
    this.scale.reset();
    this.painter.setSheet(fixed.mesh);
    this.paintedAs = null;
    const [x, y, z] = fixed.space === 'slab' ? [fixed.box[0], fixed.box[1], fixed.height] : fixed.box;
    this.half = fixed.wall ? [fixed.wall.edge, fixed.wall.edge, 0] : [x / 2, y / 2, fixed.flat ? 0 : z / 2];
    this.pieces.wall = fixed.wall && this.#wall(fixed.wall);
    if (fixed.mesh) {
      const p = fixed.mesh.positions, step = 3 * Math.max(1, Math.floor(p.length / 3000));
      this.outline = Float32Array.from({ length: 3 * Math.ceil(p.length / step) }, (_, i) => fixed.scale * p[Math.floor(i / 3) * step + (i % 3)]);
      this.half = [0, 1, 2].map((k) => { let m = 0; for (let i = k; i < this.outline.length; i += 3) m = Math.max(m, Math.abs(this.outline[i])); return m; });
      if (fixed.wrap.some(Boolean)) {                      // the periodic box is drawn too, and it is larger than the surface
        const corners = [];
        for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) for (const k of [-0.5, 0.5]) corners.push(i * fixed.box[0], j * fixed.box[1], k * fixed.box[2]);
        this.outline = Float32Array.from([...this.outline, ...corners]);
      }
    } else {
      const corners = [];
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) corners.push(i * this.half[0], j * this.half[1], k * this.half[2]);
      this.outline = Float32Array.from(corners);
    }
    this.radius = Math.hypot(...this.half) + 1;
    this.camera.perspective = this.app.scene.view.perspective && !fixed.flat;
    if (before?.space !== fixed.space) this.camera.axes = [...VIEWS[fixed.flat ? 'top' : 'slanted']];
    if (before?.space !== fixed.space || this.camera.following || before.N !== fixed.N) this.fit();
  }

  /** The particles that are glued to the edge of a round box */
  #wall({ at, radius }) {
    const n = at.length / 3, ball = new Float32Array(4 * n);
    for (let i = 0; i < n; i++) ball.set([at[3 * i], at[3 * i + 1], at[3 * i + 2], radius], 4 * i);
    return { ball, colour: new Uint32Array(n), way: new Float32Array(3 * n), n };
  }

  /** Which particles leave a path at the moment */
  #watch() {
    const { trails, memory } = this.app.scene.view;
    this.trails.watch(trails === 'all' ? Array.from({ length: this.N }, (_, i) => i) : trails === 'chosen' ? [...this.app.tracked] : [], memory);
  }

  invalidate() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame((now) => {
      this.waiting = false;
      if (this.app.scene.view.spin && this.fixed) {
        this.camera.spin(-0.35 * Math.min(0.1, (now - (this.spunAt ?? now)) / 1000));
        this.spunAt = now;
      } else this.spunAt = undefined;
      this.#draw();
      if (this.spunAt !== undefined) this.invalidate();
      if (!this.fresh) return;
      this.fresh = false;
      if (this.lastFrame) {
        const fps = 1000 / Math.max(1, now - this.lastFrame);
        this.fps = Number.isFinite(this.fps) ? 0.9 * this.fps + 0.1 * fps : fps;
      }
      this.lastFrame = now;
      this.app.emit('drawn');
    });
  }

  // --------------------------------------------------------------- colours

  /** Value of the shown quantity for each particle, or null if it is not a number */
  values() {
    const { frame, N } = this, { scene } = this.app, quantity = shownQuantity(scene), n = frame.directors, p = this.positions;
    if (!quantity || quantity.types || quantity.chains || usesAxesColours(scene, quantity)) return null;
    if (quantity.from === 'engine') {
      if (frame.valuesOf !== scene.view.colour) return null;
      return scene.view.colour === 'cluster' ? frame.values.map((v) => v / N) : frame.values;
    }
    if (scene.view.colour === 'height') return Float32Array.from({ length: N }, (_, i) => p[3 * i + 2]);
    if (!n) return null;
    // An axis has no head, so angles that differ by 180 degrees are the same and get the same colour.
    if (quantity.half) return Float32Array.from({ length: N }, (_, i) => { const a = 2 * DEGREES * Math.atan2(n[3 * i + 1], n[3 * i]); return a > 180 ? a - 360 : a < -180 ? a + 360 : a; });
    return Float32Array.from({ length: N }, (_, i) => DEGREES * Math.atan2(n[3 * i + 1], n[3 * i]));
  }

  /** Colour the surface by its curvature. This changes only with the surface, the choice and the background. */
  #paintSurface() {
    const { fixed: { mesh, scale }, dark } = this, { surfaceColour } = this.app.scene.view, as = `${surfaceColour} ${dark}`;
    if (as === this.paintedAs) return;
    this.paintedAs = as;
    this.painted = mesh && surfaceColour !== 'plain' ? paintSurface(mesh, surfaceColour, scale, dark) : null;       // also for the legend
    this.painter.paintSheet(this.painted?.colours);
  }

  #findColours() {
    const { N, fixed, frame } = this, { scene } = this.app, quantity = shownQuantity(scene);
    if (this.themeFor !== scene.view.background) this.readTheme();
    this.#paintSurface();
    if (this.colours?.length !== N) this.colours = new Uint32Array(N);
    this.stale = false;
    this.table = null;
    const values = this.values();
    if (values) {
      this.scale.adapt(values, quantity, scene);
      this.table = this.scale.table(scene.view.map, this.dark);
    }
    const n = frame.directors, vectors = n && usesAxesColours(scene, quantity);
    for (let i = 0; i < N; i++) {
      let c = this.theme.types[0];
      if (values) c = Number.isNaN(values[i]) ? pack(150, 150, 150) : this.scale.colour(values[i], this.table);
      else if (vectors) c = axesColour(n[3 * i], n[3 * i + 1], n[3 * i + 2], quantity.half);
      else if (quantity?.chains) c = chainColour(fixed.molecules[i], this.dark);
      else if (quantity?.types && fixed.types[i] === 2) c = this.theme.types[1];
      this.colours[i] = c;
    }
  }

  // --------------------------------------------------------------- drawing

  /** Particles that the user has picked out: the selection, or else those that are tracked or labelled */
  #chosen() {
    const { selection, tracked, labelled } = this.app;
    if (selection.size) return selection;
    return tracked.size || labelled.size ? new Set([...tracked, ...labelled]) : null;
  }

  /** Sort particles into those that hide what is behind them, those that let it shine through, and those that are not shown. */
  #sortParticles() {
    const { N, fixed, positions: p, camera } = this, { view } = this.app.scene, { hidden } = this.app, chosen = view.others < 1 ? this.#chosen() : null;
    if (this.shown.length < N) {
      this.shown = new Int32Array(N);
      this.alphas = new Uint8Array(N);
      for (const part of [this.pieces.opaque, this.pieces.clear]) Object.assign(part, { ball: new Float32Array(4 * N), colour: new Uint32Array(N), way: new Float32Array(3 * N), half: new Float32Array(N) });
    }
    const axis = { x: 0, y: 1, z: 2 }[view.slice] ?? -1, half = axis >= 0 ? this.half[axis] : 0;
    const low = (2 * Math.min(view.cutLow, view.cutHigh) - 1) * half - 1e-3, high = (2 * Math.max(view.cutLow, view.cutHigh) - 1) * half + 1e-3;
    const { opaque, clear } = this.pieces, n = this.frame.directors, behind = [];
    this.numShown = opaque.n = clear.n = 0;
    const put = (part, i, alpha) => {
      const m = part.n++;
      part.ball[4 * m] = p[3 * i];
      part.ball[4 * m + 1] = p[3 * i + 1];
      part.ball[4 * m + 2] = p[3 * i + 2];
      part.ball[4 * m + 3] = this.darts ? 2 * DART.head * fixed.radii[i] * this.grown : this.#radius(i);
      part.half[m] = this.#half(i) + (this.darts ? this.#radius(i) : 0);
      part.colour[m] = ((this.colours[i] & 0xffffff) | (alpha << 24)) >>> 0;
      if (n) for (let c = 0; c < 3; c++) part.way[3 * m + c] = n[3 * i + c];
    };
    for (let i = 0; i < N; i++) {
      const second = fixed.types[i] === 2;
      this.alphas[i] = 0;
      if ((second ? !view.show2 : !view.show1) || hidden.has(i)) continue;
      if (axis >= 0 && !(p[3 * i + axis] >= low && p[3 * i + axis] <= high)) continue;
      const alpha = Math.round(255 * (second ? view.opacity2 : view.opacity) * (chosen && !chosen.has(i) ? view.others : 1));
      if (alpha < 4) continue;
      this.alphas[i] = alpha;
      this.shown[this.numShown++] = i;
      if (alpha === 255) put(opaque, i, 255);
      else behind.push(i);
    }
    if (behind.length) {
      const a = camera.axes, near = Float32Array.from({ length: N });
      for (const i of behind) near[i] = a[6] * p[3 * i] + a[7] * p[3 * i + 1] + a[8] * p[3 * i + 2];
      behind.sort((i, j) => near[i] - near[j]);
      for (const i of behind) put(clear, i, this.alphas[i]);
    }
  }

  /** What is drawn lies within this distance from a point, or from a line in the middle of a rod or an arrow. */
  #radius(i) { return this.fixed.radii[i] * this.grown * (this.darts ? 1.5 * DART.head : 1); }

  /** Half the length of that line. 0 for balls. */
  #half(i) {
    const { fixed, grown } = this, line = fixed.lines ? 0.5 * fixed.lines[i] * grown : 0;
    return this.darts ? line + DART.length * fixed.radii[i] * grown - this.#radius(i) : line;
  }

  /** From the middle of a particle to the front end of that line, on the screen */
  #ahead(i, s) {
    const { camera: { axes: a }, frame: { directors: n } } = this, l = this.#half(i) * s;
    if (!l || !n) return [0, 0];
    const [x, y, z] = [n[3 * i], n[3 * i + 1], n[3 * i + 2]];
    return [l * (a[0] * x + a[1] * y + a[2] * z), -l * (a[3] * x + a[4] * y + a[5] * z)];
  }

  /** Tracked particles have colours that are easy to tell apart, in the order in which they were chosen. */
  pathColour(id) { return chainColour([...this.app.tracked].indexOf(id) + 0.9, this.dark); }

  #copies() {
    const { fixed } = this;
    if (fixed.space !== 'plane' || !this.app.scene.view.copies) return HERE;
    const list = [...HERE];
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (i || j) list.push({ x: i * fixed.box[0], y: j * fixed.box[1], fade: COPY_FADE });
    return list;
  }

  /** Two halves for each bond, in the colours of its particles, so that a bond across the boundary comes out right. */
  #bonds() {
    const { fixed, positions: p } = this, { bonds, box, wrap } = fixed, count = bonds.length / 2, solid = this.pieces.bonds, faint = this.pieces.bonds2;
    for (const part of [solid, faint]) {
      if (!(part.colour?.length >= 2 * count)) Object.assign(part, { a: new Float32Array(6 * count), b: new Float32Array(6 * count), colour: new Uint32Array(2 * count) });
      part.n = 0;
    }
    for (let k = 0; k < count; k++) {
      const i = bonds[2 * k], j = bonds[2 * k + 1], alpha = Math.min(this.alphas[i], this.alphas[j]);
      if (!alpha) continue;
      const part = alpha === 255 ? solid : faint;
      for (const [from, to] of [[i, j], [j, i]]) {
        const m = part.n++;
        for (let c = 0; c < 3; c++) {
          let d = p[3 * to + c] - p[3 * from + c];
          if (wrap[c]) d -= box[c] * Math.round(d / box[c]);
          part.a[3 * m + c] = p[3 * from + c];
          part.b[3 * m + c] = p[3 * from + c] + d / 2;
        }
        part.colour[m] = ((this.colours[from] & 0xffffff) | (alpha << 24)) >>> 0;
      }
    }
  }

  /** The speed that an arrow one diameter long stands for: that of a particle that is alone, or more if many are much faster. */
  #speedUnit(v) {
    const speeds = Float32Array.from({ length: this.N }, (_, i) => Math.hypot(v[3 * i], v[3 * i + 1], v[3 * i + 2])).sort();
    const want = Math.max(1e-9, freeSpeed(this.app.scene), speeds[Math.floor(0.95 * (this.N - 1))] / 2), now = this.speedUnit;
    // Follow slowly, so that arrows do not flicker, but jump if the speeds are far off.
    this.speedUnit = now > 0.5 * want && now < 2 * want && Math.abs(now - want) > 0.01 * want ? now + 0.08 * (want - now) : want;
    return this.speedUnit;
  }

  /** Arrows for the directors, which lie on the particles, or for the velocities, which start in their middle */
  #arrows(what) {
    const { positions: p, fixed, frame: { [what]: v } } = this, { view } = this.app.scene, part = this.pieces[what], fast = what === 'velocities';
    part.n = 0;
    if (!v) return part;
    if (!(part.a?.length >= 3 * this.N)) Object.assign(part, { a: new Float32Array(3 * this.N), b: new Float32Array(3 * this.N) });
    const long = fast ? view.arrows / this.#speedUnit(v) : 0;
    for (let m = 0; m < this.numShown; m++) {
      const i = this.shown[m], back = fast ? 0 : 1.15 * fixed.radii[i] + (fixed.lines ? 0.5 * fixed.lines[i] : 0), ahead = fast ? long : back;
      if (fast && long * Math.hypot(v[3 * i], v[3 * i + 1], v[3 * i + 2]) < 0.05) continue;
      for (let c = 0; c < 3; c++) {
        part.a[3 * part.n + c] = p[3 * i + c] - back * v[3 * i + c];
        part.b[3 * part.n + c] = p[3 * i + c] + ahead * v[3 * i + c];
      }
      part.n++;
    }
    return part;
  }

  #boxLines() {
    const [x, y, z] = this.half, a = [], b = [], corners = z > 0 ? [-z, z] : [0];
    const line = (from, to) => {
      for (let i = 0; i < 12; i++) {                  // in pieces, since a piece that reaches behind the eye is left out
        const at = (t) => from.map((u, k) => u + (to[k] - u) * t);
        a.push(...at(i / 12));
        b.push(...at((i + 1) / 12));
      }
    };
    for (const h of corners) {
      line([-x, -y, h], [x, -y, h]);
      line([x, -y, h], [x, y, h]);
      line([x, y, h], [-x, y, h]);
      line([-x, y, h], [-x, -y, h]);
    }
    if (z > 0) for (const i of [-x, x]) for (const j of [-y, y]) line([i, j, -z], [i, j, z]);
    const n = a.length / 3, colour = ((this.theme.inkPacked & 0xffffff) | (150 << 24)) >>> 0;
    return { a: Float32Array.from(a), b: Float32Array.from(b), colour: new Uint32Array(n).fill(colour), n };
  }

  #draw() {
    const { ink, camera, painter } = this;
    if (!this.ratio) return;
    ink.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ink.clearRect(0, 0, camera.width, camera.height);
    if (!this.frame) {
      painter.begin({ camera, paper: this.theme.paperParts, fog: [0, 1], reach: 1 });
      return;
    }
    const { scene } = this.app, { view } = scene, { fixed } = this;
    if (this.stale) this.#findColours();
    // In a large system arrows are drawn large enough to be seen.
    this.darts = view.shape === 'arrows' && !!this.frame.directors;
    this.grown = view.size * (this.darts ? Math.max(this.dart, DART.least / (DART.length * camera.scale)) : 1);
    this.#watch();
    this.#sortParticles();
    const copies = this.#copies(), away = Math.hypot(...camera.target);
    painter.begin({ camera, paper: this.theme.paperParts, fog: [0.85 * view.fog, this.radius], reach: this.radius * (copies.length > 1 ? 3.2 : 1) + away + 3 });

    const mark = (view.caps || this.darts) && this.frame.directors ? (scene.activity.kind === 'nematic' && !isVicsek(scene) ? 2 : 1) : 0, { opaque, clear } = this.pieces;
    const draw = (part, how) => (this.darts ? painter.drawDarts(part, { ...how, lift: fixed.largest * this.grown }) : fixed.lines ? painter.drawCapsules(part, how) : painter.drawBalls(part, how));
    if (opaque.n) draw(opaque, { mark, copies });
    if (this.pieces.wall && view.box) {
      this.pieces.wall.colour.fill(this.theme.wall);
      painter.drawBalls(this.pieces.wall, { mark: 0, copies: HERE });
    }
    const { bonds, bonds2 } = this.pieces, radius = 0.24 * view.size + 0.03;
    bonds.n = bonds2.n = 0;
    if (view.bonds && fixed.bonds.length) this.#bonds();
    if (bonds.n) painter.drawRods(bonds, { radius, copies });
    if (view.directors || view.velocities) {
      const slant = fixed.lines ? Math.max(0.1, Math.abs(camera.axes[8])) : 1, above = (1.1 * this.grown * fixed.largest) / slant;       // seen at an angle, there is more rod below its surface
      if (view.directors) painter.drawArrows(this.#arrows('directors'), { head: view.velocities ? 0.38 : 0.42, lift: above, ink: this.theme.inkParts, copies });
      // The velocities lie on top and are much slimmer, so that both heads can be seen where they point the same way.
      if (view.velocities) painter.drawArrows(this.#arrows('velocities'), { head: view.directors || this.darts ? 0.2 : 0.42, lift: above + 0.05, ink: this.theme.velocity, copies });
    }
    if (view.box && (fixed.periodic || fixed.space === 'slab')) painter.drawLines(this.#boxLines(), { width: 1.4 * this.ratio, copies: HERE });
    if (this.trails.count > 1) {
      // The paths of a few particles lie on top of the others, each in a colour of its own.
      const all = view.trails === 'all', lines = this.trails.lines(this.pieces.trails, (id) => (this.app.hidden.has(id) ? null : all ? this.colours[id] : this.pathColour(id)), fixed.box, fixed.wrap);
      if (lines.n) painter.drawLines(lines, { width: (all ? 1.5 : 2.6) * this.ratio, lift: all ? 0.02 : 1.15 * fixed.largest * view.size, copies });
    }
    if (fixed.mesh) {
      const low = [-1e9, -1e9, -1e9], high = [1e9, 1e9, 1e9], axis = { x: 0, y: 1, z: 2 }[view.slice];
      if (axis !== undefined) {
        low[axis] = (2 * Math.min(view.cutLow, view.cutHigh) - 1) * this.half[axis] - 1e-3;
        high[axis] = (2 * Math.max(view.cutLow, view.cutHigh) - 1) * this.half[axis] + 1e-3;
      }
      painter.drawSheet({ scale: fixed.scale, tint: this.theme.tint, line: this.theme.inkParts, opacity: view.surface, lines: view.grid && fixed.mesh.grid ? SURFACES[fixed.space].lines : [0, 0], low, high });
    }
    if (bonds2.n) painter.drawRods(bonds2, { radius, copies, clear: true });
    if (clear.n) draw(clear, { mark, copies, clear: true });

    this.#drawAxes();
    this.#drawChosen();
    this.app.paint(ink, this);
    this.app.emit('coloured');
  }

  /** Small arrows for the three directions, in a corner of the picture */
  #drawAxes() {
    const { ink, camera } = this, a = camera.axes;
    if (this.fixed.flat && a[8] > 0.9999 && a[0] > 0.9999) return;
    const x = 44, y = camera.height - 44, long = 26;
    ink.save();
    ink.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`;
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.lineCap = 'round';
    ink.lineWidth = 1.8;
    [0, 1, 2].map((k) => ({ name: 'xyz'[k], dx: a[k], dy: -a[3 + k], near: a[6 + k] })).sort((p, q) => p.near - q.near).forEach(({ name, dx, dy, near }) => {
      ink.strokeStyle = ink.fillStyle = this.theme.ink(0.6 + 0.4 * near);
      ink.beginPath();
      ink.moveTo(x, y);
      ink.lineTo(x + long * dx, y + long * dy);
      ink.stroke();
      ink.fillText(name, x + (long + 9) * dx, y + (long + 9) * dy);
    });
    ink.restore();
  }

  /** Rings around selected particles, and labels */
  #drawChosen() {
    const { ink, camera, positions: p, fixed } = this, { view } = this.app.scene, { selection, labelled, followed } = this.app;
    const place = (i) => {
      const [x, y, near, s] = camera.toScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      return s > 0 && this.alphas[i] ? { x, y, near, r: this.#radius(i) * s, ahead: this.#ahead(i, s) } : null;
    };
    const ring = ({ x, y, ahead: [dx, dy] }, r) => {
      const turn = Math.atan2(dy, dx);
      ink.beginPath();
      if (dx || dy) {                                 // around both ends of a rod
        ink.arc(x + dx, y + dy, r, turn - TURN / 4, turn + TURN / 4);
        ink.arc(x - dx, y - dy, r, turn + TURN / 4, turn + (3 * TURN) / 4);
        ink.closePath();
      } else ink.arc(x, y, r, 0, TURN);
      ink.stroke();
    };
    ink.save();
    ink.lineWidth = 2.2;
    for (const i of new Set([...selection, ...(followed >= 0 ? [followed] : [])])) {
      const at = place(i);
      if (!at) continue;
      ink.strokeStyle = this.theme.ember(at.near < -0.1 * this.radius && fixed.mesh ? 0.5 : 1);
      ring(at, Math.max(3.5, at.r + 1.5));
    }
    if (view.trails === 'chosen') for (const i of this.app.tracked) {
      const at = place(i);
      if (!at || selection.has(i)) continue;
      ink.strokeStyle = unpack(this.pathColour(i));
      ring(at, Math.max(3, at.r));
    }
    if (view.labels !== 'none') {
      const ids = view.labels === 'all' ? this.shown.subarray(0, Math.min(this.numShown, MOST_LABELS)) : labelled;
      ink.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue('--font-sans')}`;
      ink.textBaseline = 'middle';
      ink.lineJoin = 'round';
      ink.lineWidth = 3.5;
      for (const i of ids) {
        const at = place(i);
        if (!at) continue;
        const inside = at.r > 13, far = at.near < -0.1 * this.radius && fixed.mesh;
        ink.globalAlpha = far ? 0.45 : 1;
        ink.textAlign = inside ? 'center' : 'left';
        ink.strokeStyle = this.theme.paper(0.85);
        ink.fillStyle = this.theme.ink(1);
        const x = inside ? at.x : at.x + at.r + 4 + (this.darts ? Math.abs(at.ahead[0]) : 0);
        ink.strokeText(String(i), x, at.y);
        ink.fillText(String(i), x, at.y);
      }
    }
    ink.restore();
  }

  // --------------------------------------------------------------- pointer

  /** The particle under a point on the screen, or -1. */
  look(sx, sy) {
    let particle = -1, best = -Infinity;
    const { camera, positions: p, fixed } = this;
    if (this.frame) for (let m = 0; m < this.numShown; m++) {
      const i = this.shown[m], [x, y, near, s] = camera.toScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      const r = Math.max(4, this.#radius(i) * s);
      if (!(s > 0 && near > best)) continue;
      let ex = sx - x, ey = sy - y;
      if (fixed.lines || this.darts) {                // from the closest point of the line in the middle
        const [dx, dy] = this.#ahead(i, s), t = Math.max(-1, Math.min(1, (ex * dx + ey * dy) / Math.max(1e-9, dx * dx + dy * dy)));
        [ex, ey] = [ex - t * dx, ey - t * dy];
      }
      if (ex * ex + ey * ey < r * r) [particle, best] = [i, near];
    }
    return { sx, sy, particle };
  }

  /** All particles that are shown inside a loop on the screen: [[sx, sy], ...] */
  inside(loop) {
    const { camera, positions: p } = this, found = [];
    for (let m = 0; m < this.numShown; m++) {
      const i = this.shown[m], [x, y, , s] = camera.toScreen(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      let within = false;
      for (let a = 0, b = loop.length - 1; a < loop.length; b = a++) {
        const [xa, ya] = loop[a], [xb, yb] = loop[b];
        if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) within = !within;
      }
      if (s > 0 && within) found.push(i);
    }
    return found;
  }

  /** Move by hand: 'turn' or 'move' */
  steer(how, dx, dy) {
    if (how === 'turn') this.camera.rotate(dx, dy);
    else this.camera.pan(dx, dy);
    this.app.emit('view');
    this.invalidate();
  }

  zoom(factor, sx = this.camera.width / 2, sy = this.camera.height / 2) {
    this.camera.zoomAt(sx, sy, factor);
    this.app.emit('view');
    this.invalidate();
  }

  #listen() {
    const canvas = this.over;
    const at = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { ...this.look(event.clientX - rect.left, event.clientY - rect.top), shift: event.shiftKey };
    };
    const touches = new Map();
    let down = null;

    canvas.addEventListener('blur', () => canvas.classList.remove('by-pointer'));
    canvas.addEventListener('pointerdown', (event) => {
      canvas.classList.add('by-pointer');            // the frame that marks the focus is for the keyboard
      canvas.setPointerCapture(event.pointerId);
      if (document.activeElement !== canvas) document.activeElement?.blur();      // so that shortcuts do not end up in a control
      const p = at(event);
      if (event.pointerType === 'touch') touches.set(event.pointerId, p);
      if (touches.size === 2) {                    // two fingers: move and zoom
        if (down?.tool) this.app.tool.cancel?.();
        down = null;
        return;
      }
      const usual = this.app.tool.moves ?? this.app.usualMove(), other = usual === 'turn' ? 'move' : 'turn', plain = event.button === 0 && !event.shiftKey;
      down = { p, moved: false, button: event.button, tool: event.button === 0 && this.app.tool.start?.(p) === true, how: plain ? usual : other };
      if (down.tool) this.invalidate();
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = at(event);
      if (touches.has(event.pointerId) && touches.size === 2) {
        const [a, b] = [...touches.values()], other = a === touches.get(event.pointerId) ? b : a, before = touches.get(event.pointerId);
        const d0 = Math.hypot(before.sx - other.sx, before.sy - other.sy), d1 = Math.hypot(p.sx - other.sx, p.sy - other.sy);
        this.camera.pan((p.sx - before.sx) / 2, (p.sy - before.sy) / 2);
        touches.set(event.pointerId, p);
        this.zoom(d1 / Math.max(1, d0), (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
        return;
      }
      if (touches.has(event.pointerId)) touches.set(event.pointerId, p);
      this.pointer = p;
      if (down) {
        if (!down.moved && Math.hypot(p.sx - down.p.sx, p.sy - down.p.sy) < 4) return;
        const last = down.last ?? down.p;
        if (down.tool) this.app.tool.drag(p);
        else {
          this.steer(down.how, p.sx - last.sx, p.sy - last.sy);
          canvas.classList.add('is-dragging');
        }
        down.moved = true;
        down.last = p;
        this.invalidate();
      }
      this.app.emit('hover', p);
      if (this.app.tool.paint) this.invalidate();
    });

    const up = (event) => {
      const p = at(event), was = down;
      touches.delete(event.pointerId);
      down = null;
      canvas.classList.remove('is-dragging');
      if (!was) return;
      if (event.type === 'pointercancel') this.app.tool.cancel?.();
      else if (was.tool && was.moved) this.app.tool.end(p);
      else if (!was.moved && was.button === 0) {
        this.app.tool.cancel?.();
        this.app.tool.click?.(p);
      }
      if (event.pointerType === 'touch') this.pointer = null;
      this.invalidate();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.app.emit('hover', null);
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect(), lines = event.deltaMode === 1 ? 16 : 1;
      this.zoom(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!way) return;
      event.preventDefault();
      this.steer(event.shiftKey ? 'move' : this.app.usualMove(), 24 * way[0], 24 * way[1]);
    });
  }

  /** The picture as one canvas, for export. factor: how many times more pixels than on screen in each direction. */
  compose(factor = 1) {
    const { ratio, painter: { gl } } = this, most = Math.min(8192, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    this.ratio = Math.min(ratio * factor, most / Math.max(this.camera.width, this.camera.height));
    this.#setSize();
    this.#draw();
    const out = document.createElement('canvas');
    out.width = this.base.width;
    out.height = this.base.height;
    const ink = out.getContext('2d');
    ink.drawImage(this.base, 0, 0);
    ink.drawImage(this.over, 0, 0);
    const drawn = this.ratio;
    this.ratio = ratio;
    this.#setSize();
    this.#draw();
    return { picture: out, ratio: drawn };
  }
}
