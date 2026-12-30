// The state of the page and everything that can be done to it.
//
// The scene holds all settings, and the worker holds the particles. A change of a setting goes through change(), which
// updates the scene and tells whoever needs to know. Parts of the page listen with on().

import { EXAMPLES } from '../examples/index.js';
import { EngineClient } from './engine-client.js';
import { fitStep } from './model.js';
import { needsCorrections, pythonScript } from './pysamos.js';
import { FORMAT, VERSION, clone, defaultScene, isFlat, isSurface, isVicsek, readScene } from './scene.js';
import { $, download, h } from './ui/dom.js';
import { History } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { drawLegends } from './ui/legend.js';
import { Viewer } from './view/viewer.js';

const KINDS = ['pair', 'integrator', 'length', 'bond', 'coulomb'];       // settings that change what kind of forces there are

export class App {
  constructor() {
    this.listeners = new Map();
    this.scene = defaultScene();
    this.frame = null;
    this.running = false;
    this.history = new History();
    this.pastRuns = [];
    this.measured = '';                         // name of the run that is being measured
    this.selection = new Set();                 // numbers of particles, as in the sets below
    this.hidden = new Set();
    this.tracked = new Set();
    this.labelled = new Set();
    this.followed = -1;
    this.live = new Set();                      // functions that refresh numbers in the panels
    this.shownGraphs = new Set();
    this.tool = {};                             // the tool in use; see js/tools/index.js
    this.viewer = new Viewer($('stage'), this);
    this.engine = new EngineClient({
      onFrame: (frame) => this.#receive(frame),
      onCrash: (message) => this.notice(message, true),
    });
    this.on('drawn', () => {
      this.engine.drawn();
      this.#refresh();
    });
  }

  on(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(listener);
  }

  emit(event, detail) {
    for (const listener of this.listeners.get(event) ?? []) listener(detail);
  }

  // ----------------------------------------------------------------- frames

  #receive(frame) {
    const fresh = !!frame.fixed;
    this.frame = frame;
    if (fresh) {
      this.history.clear();
      for (const set of [this.selection, this.hidden, this.tracked, this.labelled]) set.clear();
      this.followed = -1;
    }
    const s = frame.status;
    this.history.add({
      time: s.time, energy: s.energy / s.particles, temperature: s.temperature, polar: s.polar, nematic: s.nematic, rotation: s.rotation,
      cluster: s.largestCluster, msd: frame.msd, meanForce: s.meanForce, maxForce: s.maxForce,
    });
    this.viewer.show(frame);
    if (fresh) {
      this.emit('system');
      this.emit('selection');
    }
    if (frame.stopped) {
      this.setRunning(false);
      this.notice(`The simulation has stopped. ${frame.stopped}`, true);
    }
    if (frame.finished) {
      this.setRunning(false);
      this.notice(`FIRE has found a minimum of the energy after ${s.steps} steps.`);
    }
    this.emit('frame', frame);
  }

  /** Numbers and graphs are for reading, so a few times per second is enough. */
  #refresh(now = performance.now()) {
    if (this.running && now - (this.refreshed ?? 0) < 160) return;
    this.refreshed = now;
    for (const refresh of this.live) if (!refresh()) this.live.delete(refresh);
    for (const graph of this.shownGraphs) {
      if (graph.element.isConnected) {
        graph.used = true;
        graph.refresh();
      } else if (graph.used) this.shownGraphs.delete(graph);
    }
    this.emit('refresh');
  }

  // ---------------------------------------------------------------- running

  setRunning(running) {
    this.running = running;
    this.emit('running');
  }

  async run() {
    if (this.running) return;
    this.notice(null);
    this.setRunning(true);
    await this.engine.send('run');
  }

  async pause() {
    if (!this.running) return;
    this.setRunning(false);
    await this.engine.send('pause');
  }

  toggle() { return this.running ? this.pause() : this.run(); }

  async step() {
    this.setRunning(false);
    await this.try(() => this.engine.send('step', { steps: this.scene.dynamics.stepsPerFrame }));
  }

  /** Do something that can be refused, and show the reason if it is. Returns true on success. */
  async try(action) {
    try {
      this.notice(null);
      await action();
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  // --------------------------------------------------------------- settings

  /** Change one setting. The panel is drawn again if other controls depend on it. */
  change(group, key, value) {
    if (this.scene[group][key] === value) return;
    const before = clone(this.scene);
    this.scene[group][key] = value;
    if (group === 'view') {
      this.#changeView(key);
      return;
    }
    if (key === 'space') this.#fitSpace(before);
    if (key === 'integrator') this.#fitShape(before);
    if (key !== 'dt') this.#fitStep(before, KINDS.includes(key));
    const again = ['system', 'rods'].includes(group) || (group === 'chains' && ['length', 'bond'].includes(key)) || (group === 'forces' && key === 'pair');
    if (again) this.reset();
    else {
      this.#sendSettings();
      clearTimeout(this.remeasure);
      if (key !== 'stepsPerFrame') this.remeasure = setTimeout(() => this.measureAgain(), 300);
    }
    if (typeof value !== 'number' || ['length', 'fraction', 'coulomb'].includes(key)) this.sidebar.renderPanel();
  }

  #changeView(key) {
    if (key === 'perspective') this.viewer.camera.perspective = this.scene.view.perspective && !isFlat(this.scene);
    this.show();
    if (['colour', 'surfaceColour', 'shape', 'caps', 'directors', 'velocities', 'slice', 'trails', 'labels'].includes(key)) this.sidebar.renderPanel();
    if (key === 'graph') this.emit('graph');
    this.emit('look');
  }

  /** A packing that is usual in the plane is far too dense in space, and the other way round. */
  #fitSpace(before) {
    const { system } = this.scene, flat = isSurface(this.scene);
    if (flat !== isSurface(before)) system.packing = flat ? 0.5 : 0.2;
    if (!['plane', 'bulk'].includes(system.space)) system.start = 'random';
  }

  /** Vicsek particles are points with a direction and look like arrows. Particles that push each other have a size and look like balls. */
  #fitShape(before) {
    const { forces, view } = this.scene, vicsek = isVicsek(this.scene);
    if (vicsek === isVicsek(before) || (!vicsek && forces.pair === 'none')) return;
    view.shape = vicsek ? 'arrows' : 'balls';
    this.#changeView('shape');
  }

  /** Make the time step shorter if the new settings need it. For another kind of forces it can also get longer. */
  #fitStep(before, other) {
    if (!fitStep(this.scene, before, other)) return;
    this.remark = `The time step is now ${this.scene.dynamics.dt}, to suit the new forces.`;
    setTimeout(() => {
      if (this.remark && $('notice').hidden) this.notice(this.remark);
      this.remark = null;
    }, 600);
  }

  /** Sliders can fire faster than the worker answers, so only the latest settings are sent. */
  async #sendSettings() {
    this.unsent = true;
    if (this.sending) return;
    this.sending = true;
    while (this.unsent) {
      this.unsent = false;
      const sent = clone(this.scene);
      if (await this.try(() => this.engine.send('settings', sent))) this.good = sent;
    }
    this.sending = false;
  }

  /** Tell the worker which values the picture needs. */
  async show() {
    const { colour, shape, caps, directors, velocities, graph } = this.scene.view;
    this.viewer.recolour();
    await this.engine.send('show', {
      colour, directors: caps || directors || shape === 'arrows', velocities, pairs: graph === 'pairs' || this.analysing === true, chosen: this.selection.size === 1 ? [...this.selection][0] : -1,
    });
  }

  hold(held) {
    this.viewer.scale.held = held;
    this.viewer.recolour();
  }

  // ----------------------------------------------------------------- system

  /** Make the system described by the scene. If that is refused, the old settings come back. */
  async build() {
    this.setRunning(false);
    const busy = setTimeout(() => this.notice('Placing the particles …'), 250);
    try {
      await this.engine.send('create', clone(this.scene));
      this.good = clone(this.scene);
      clearTimeout(busy);
      this.notice(null);
      this.measured = this.#runName();
      this.pastRuns = [];
      return true;
    } catch (error) {
      clearTimeout(busy);
      if (this.good) this.scene = { ...clone(this.good), view: this.scene.view };
      this.remark = null;
      this.notice(error.message, true);
      this.sidebar.renderPanel();
      return false;
    }
  }

  /** Start again from the same system, running if it was running. */
  async reset() {
    const running = this.running;
    clearTimeout(this.remeasure);
    if (!(await this.build())) return;
    if (running) await this.run();
  }

  async openExample(id) {
    const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    await this.loadScene({ format: FORMAT, version: VERSION, ...example.scene, id: example.id, label: example.label });
    const url = new URL(location.href);
    if (example.id === EXAMPLES[0].id) url.searchParams.delete('example');
    else url.searchParams.set('example', example.id);
    history.replaceState(null, '', url);
  }

  async loadScene(source) {
    this.scene = readScene(source);
    this.example = EXAMPLES.find((e) => e.id === this.scene.id);
    this.good = null;
    this.viewer.camera.following = true;
    this.emit('scene');
    await this.show();
    await this.build();
    this.useTool(this.tools[0]);
    this.sidebar.renderPanel();
  }

  /** One of the buttons in the guide. set changes settings, run does anything else, look turns the picture. */
  async attempt({ set = {}, run, look, start = true }) {
    await this.try(async () => {
      const groups = new Set(Object.keys(set).map((path) => path.split('.')[0])), before = clone(this.scene);
      for (const [path, value] of Object.entries(set)) {
        const [group, key] = path.split('.');
        this.scene[group][key] = value;
      }
      this.scene = readScene(this.scene);
      if (!Object.hasOwn(set, 'dynamics.dt')) this.#fitStep(before, true);
      this.remark = null;
      if (groups.has('view')) {
        await this.show();
        this.emit('graph');
        this.emit('look');
      }
      const again = groups.has('system') || groups.has('chains') || groups.has('rods') || Object.hasOwn(set, 'forces.pair');
      if (again) {
        if (!(await this.build())) return;
      } else if ([...groups].some((g) => g !== 'view')) {
        await this.#sendSettings();
        await this.measureAgain();
      }
      if (look) this.viewer.lookFrom(look);
      await run?.(this);
      if (start) await this.run();
    });
    this.sidebar.renderPanel();
  }

  // ------------------------------------------------------------ measurement

  #runName() {
    const { system, activity, alignment, dynamics } = this.scene;
    if (isVicsek(this.scene)) return `φ = ${system.packing}, v₀ = ${dynamics.speed}, η = ${dynamics.noise}, r₀ = ${alignment.range}`;
    return [`φ = ${system.packing}`, `F = ${activity.force}`, `Dᵣ = ${activity.Dr}`, ...(alignment.pair !== 'none' ? [`J = ${alignment.J}`] : []),
      ...(alignment.self !== 'none' ? [`τ = ${alignment.tau}`] : []), `T = ${dynamics.temperature}`].join(', ');
  }

  /** Measure displacements from here on. The finished run stays in the graph. */
  async measureAgain() {
    clearTimeout(this.remeasure);
    const { x, y } = this.history.column('msd', this.frame?.markedAt), start = this.frame?.markedAt ?? 0;
    if (x.length > 10) this.pastRuns = [...this.pastRuns.filter((r) => r.name !== this.measured), { x: x.map((t) => t - start), y, name: this.measured }].slice(-3);
    this.measured = this.#runName();
    await this.engine.send('mark');
  }

  // -------------------------------------------------------- chosen particles

  select(ids = []) {
    this.selection = new Set(ids);
    if (this.frame) this.show();
    this.emit('selection');
  }

  /** Put particles into one of the sets 'hidden', 'tracked' or 'labelled', or take them out if all of them are in it. */
  mark(what, ids = [...this.selection]) {
    const set = this[what], all = ids.length > 0 && ids.every((i) => set.has(i));
    for (const i of ids) all ? set.delete(i) : set.add(i);
    const { view } = this.scene, needed = { tracked: 'trails', labelled: 'labels' }[what];
    if (needed && !all && view[needed] === 'none') view[needed] = 'chosen';
    if (what === 'hidden' && !all) this.select([...this.selection].filter((i) => !set.has(i)));
    else this.emit('selection');
    this.viewer.recolour();
    this.sidebar.renderPanel();
  }

  /** Hide everything but the selection. */
  isolate() {
    this.hidden = new Set(Array.from({ length: this.viewer.N }, (_, i) => i).filter((i) => !this.selection.has(i)));
    this.viewer.recolour();
    this.sidebar.renderPanel();
  }

  forget(what) {
    this[what].clear();
    this.emit('selection');
    this.viewer.recolour();
    this.sidebar.renderPanel();
  }

  /** Keep a particle in the middle of the picture. */
  follow(id) {
    this.followed = this.followed === id ? -1 : id;
    this.viewer.camera.following = false;
    if (this.followed < 0) this.viewer.fit();
    else this.viewer.show(this.frame);
    this.emit('selection');
  }

  /** All particles of the chains that have a selected one */
  selectChains() {
    const { molecules } = this.viewer.fixed, chains = new Set([...this.selection].map((i) => molecules[i])), ids = [];
    molecules.forEach((c, i) => { if (chains.has(c)) ids.push(i); });
    this.select(ids);
  }

  // ------------------------------------------------------------------ tools

  /** What dragging does unless the tool has other plans: a flat system moves, all others turn. */
  usualMove() { return isFlat(this.scene) ? 'move' : 'turn'; }

  useTool(tool) {
    this.tool.cancel?.();
    this.tool = tool;
    this.viewer.invalidate();
    this.emit('tool');
    this.#showCaption();
  }

  paint(ink, viewer) {
    if (!this.tool.paint) return;
    ink.save();
    this.tool.paint(ink, viewer);
    ink.restore();
  }

  // --------------------------------------------------------------- messages

  /** A message over the picture; null takes it away. */
  notice(text, problem = false) {
    const box = $('notice');
    box.hidden = !text;
    box.classList.toggle('is-problem', problem);
    if (text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close message', onclick: () => this.notice(null) }, '×'));
  }

  #showCaption() {
    const box = $('caption');
    box.hidden = !this.tool.help;
    if (this.tool.help) box.replaceChildren(h('strong', {}, this.tool.label), h('span', {}, this.tool.help));
  }

  // ----------------------------------------------------------------- export

  fileName(what, extension, time = this.frame?.status.time ?? 0) { return `websamos-${this.scene.id}-${what}-t${+time.toPrecision(6)}.${extension}`; }

  /** factor: how many times more pixels than on screen */
  savePicture(factor = 1) {
    const { picture, ratio } = this.viewer.compose(factor);
    drawLegends(picture.getContext('2d'), this, picture, ratio);
    picture.toBlob((blob) => download(this.fileName('picture', 'png'), blob), 'image/png');
  }

  async saveParticles() {
    const table = await this.engine.send('table'), names = Object.keys(table);
    const rows = table.id.map((_, i) => names.map((name) => (Number.isNaN(table[name][i]) ? '' : table[name][i])).join(','));
    download(this.fileName('particles', 'csv'), `${[names.join(','), ...rows].join('\n')}\n`, 'text/csv');
  }

  /** What pysamos needs to go on from here: { json, script, name, corrections }. The run pauses, so that the two belong together. */
  async forSamos() {
    if (this.running) await this.pause();
    const scene = clone(this.scene), { json, calls, status, periodic } = await this.engine.send('state', { metadata: { program: 'WebSAMoS', label: scene.label, scene } });
    const name = this.fileName('samos', 'json', status.time).slice(0, -5).replace(/[^\w.-]/g, '-'), every = Math.max(1, Math.round(1 / scene.dynamics.dt));
    return {
      name, json, script: pythonScript({ scene, calls, status, periodic, file: `${name}.json`, steps: 100 * every, every }),
      corrections: needsCorrections(scene, status.box, periodic, calls),
    };
  }

  /** what: 'json', 'script' or 'both'. Returns the corrections of SAMoS this model depends on. */
  async saveForSamos(what) {
    const { name, json, script, corrections } = await this.forSamos();
    if (what !== 'script') download(`${name}.json`, json, 'application/json');
    if (what !== 'json') download(`${name}.py`, script, 'text/x-python');
    return corrections;
  }

  saveHistory() {
    const { rows } = this.history;
    if (!rows.length) return;
    const names = Object.keys(rows[0]);
    download(this.fileName('series', 'csv'), `${[names.join(','), ...rows.map((row) => names.map((n) => row[n]).join(','))].join('\n')}\n`, 'text/csv');
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('samosExplorer.theme', theme); } catch { /* storage can be switched off */ }
    $('themeToggleBtn').innerHTML = icon(theme === 'dark' ? 'theme-light' : 'theme-dark', 18);
    this.viewer.readTheme();
    this.#refresh();
  }
}
