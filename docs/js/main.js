// Builds the page around the App: top bar, tabs, status bar and what lies over the picture.

import { EXAMPLE_GROUPS } from '../examples/index.js';
import { App } from './app.js';
import { controls, live } from './ui/controls.js';
import { $, format, h } from './ui/dom.js';
import { GRAPHS, graphKey } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { updateLegends } from './ui/legend.js';
import { panels } from './ui/panels.js';
import { Sidebar } from './ui/sidebar.js';
import { makeTools } from './tools/index.js';
import { canTurn, hasChains, hasTwoTypes, isFlat, minimises } from './scene.js';

function start() {
  const app = new App();
  window.samos = app;                              // for looking around in the console, and for tests
  app.tools = makeTools(app);
  app.tool = app.tools[0];
  app.sidebar = new Sidebar(panels(app));
  app.sidebar.onShown = (tab) => {                 // the pair distribution takes time, so it is measured only while it can be seen
    const analysing = tab === 'analysis';
    if (analysing === !!app.analysing) return;
    app.analysing = analysing;
    if (app.frame) app.show();
  };
  topBar(app);
  statusBar(app);
  toolbar(app);
  overPicture(app);
  keys(app);
  return app;
}

function topBar(app) {
  const labelled = (id, name, label, onclick) => {
    $(id).replaceChildren(h('span', { class: 'button__icon', html: icon(name, 18) }), h('span', { class: 'button__label' }, label));
    $(id).onclick = onclick;
  };
  $('exampleSelect').append(...EXAMPLE_GROUPS.map(([label, list]) => h('optgroup', { label }, ...list.map((e) => h('option', { value: e.id }, e.label)))));
  $('exampleSelect').onchange = async (event) => {
    await app.openExample(event.target.value);
    app.sidebar.open('guide');
  };
  app.on('scene', () => { $('exampleSelect').value = app.scene.id; });
  const run = () => labelled('runPauseBtn', app.running ? 'pause' : 'run', app.running ? 'Pause' : 'Run', () => app.toggle());
  app.on('running', run);
  run();
  labelled('stepBtn', 'step', 'Step', () => app.step());
  labelled('resetBtn', 'reset', 'Reset', () => app.reset());
  $('snapshotBtn').innerHTML = icon('snapshot', 18);
  $('snapshotBtn').onclick = () => app.savePicture();
  $('recenterViewBtn').innerHTML = icon('recenter', 18);
  $('recenterViewBtn').onclick = () => app.viewer.fit();
  $('themeToggleBtn').onclick = () => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  app.setTheme(document.documentElement.dataset.theme);
}

function statusBar(app) {
  const value = (read) => live(app, () => (app.frame ? read(app.frame.status) : '—'));
  $('statusbar').append(...[
    ['Time', (s) => s.time.toFixed(2)],
    ['Steps', (s) => String(s.steps)],
    ['Frames/s', () => (app.running && Number.isFinite(app.viewer.fps) ? app.viewer.fps.toFixed(0) : '—')],
    ['Particles', (s) => String(s.particles)],
    ['Energy per particle', (s) => format(s.energy / s.particles)],
    ['Polar order', (s) => (canTurn(app.scene) ? s.polar.toFixed(3) : '—')],
    ['Largest cluster', (s) => `${(100 * s.largestCluster).toFixed(0)}%`],
  ].map(([name, read]) => h('div', { class: 'statusbar__item' }, h('span', {}, name), h('strong', {}, value(read)))));
}

function toolbar(app) {
  const bar = $('toolbar'), { slider } = controls(app);
  const buttons = app.tools.map((tool) => (tool ? h('button', {
    type: 'button', class: 'toolbar__tool', title: `${tool.label} (${tool.key.toUpperCase()})`, 'aria-label': tool.label, 'aria-keyshortcuts': tool.key,
    html: icon(tool.icon, 20), onclick: () => app.useTool(tool),
  }) : h('hr', {})));
  // Below the tools: what is drawn
  const card = h('div', { class: 'toolbar__card', role: 'group', 'aria-label': 'Opacity of the particles', hidden: true });
  const open = (shown) => {
    card.hidden = !shown;
    const two = hasTwoTypes(app.scene), range = { min: 0, max: 1, step: 0.01 };
    card.replaceChildren(...(shown ? [slider('view', 'opacity', two ? 'Opacity of type 1' : 'Opacity of the particles', range), two && slider('view', 'opacity2', 'Opacity of type 2', range)].filter(Boolean) : []));
    if (shown) card.querySelector('input').focus();
    mark();
  };
  const toggle = (key) => app.change('view', key, !app.scene.view[key]);
  const switches = [
    ['directors', 'Directors as arrows', 'd', () => toggle('directors'), () => app.scene.view.directors],
    ['velocities', 'Velocities as arrows', 's', () => toggle('velocities'), () => app.scene.view.velocities],
    ['opacity', 'Opacity of the particles', 'o', () => open(card.hidden), () => !card.hidden],
  ].map(([name, label, key, act, on]) => ({ key, act, on, button: h('button', {
    type: 'button', class: 'toolbar__tool', title: `${label} (${key.toUpperCase()})`, 'aria-label': label, 'aria-keyshortcuts': key, html: icon(name, 20), onclick: act,
  }) }));
  const mark = () => { for (const { button, on } of switches) button.setAttribute('aria-pressed', String(on())); };
  app.switches = switches;
  app.closeCard = () => !card.hidden && (open(false), true);
  app.on('look', mark);
  app.on('scene', () => open(false));
  addEventListener('pointerdown', (event) => { if (!bar.contains(event.target)) app.closeCard(); });
  // The slider has the focus, and keys do not leave it otherwise.
  card.addEventListener('keydown', (event) => { if (event.key === 'Escape') { app.closeCard(); switches[2].button.focus(); } });
  bar.append(...buttons, h('hr', {}), ...switches.map((s) => s.button), card);
  mark();
  bar.hidden = false;
  const update = () => {
    $('overlayCanvas').classList.toggle('is-aiming', app.tool !== app.tools[0] && !app.tool.moves);
    app.tools.forEach((tool, i) => tool && buttons[i].setAttribute('aria-pressed', String(tool === app.tool)));
  };
  app.on('tool', update);
  update();
}

function overPicture(app) {
  // Colour bar
  let lastLegend = 0, legendKey = '';
  app.on('coloured', () => {
    const now = performance.now(), { view, system, activity } = app.scene;
    const key = [view.colour, view.map, view.background, view.directors, view.velocities, system.space, system.fraction, activity.force, activity.force2, app.viewer.dark, view.surfaceColour, app.viewer.painted?.scale.high].join('|');
    if (key === legendKey && now - lastLegend < 250) return;
    legendKey = key;
    lastLegend = now;
    updateLegends(app);
  });

  const zoom = () => { $('zoomLabel').textContent = `${Math.round((100 * app.viewer.camera.scale) / app.viewer.camera.fitted)}%`; };
  app.on('view', zoom);
  zoom();

  // One graph can lie on the picture
  let card = null;
  const showGraph = () => {
    const spec = GRAPHS[app.scene.view.graph], box = $('graphCard');
    box.hidden = !spec;
    box.replaceChildren();
    card = null;
    if (!spec) return app.viewer.cover(null);
    const graph = spec.make();
    box.append(h('div', { class: 'graph-card__head' }, h('strong', {}, spec.label),
      h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close graph', onclick: () => app.change('view', 'graph', 'none') }, '×')), graph.element, ...[graphKey(spec)].filter(Boolean));
    card = { refresh: () => spec.fill(graph, app) };
    card.refresh();
    app.viewer.cover(box);
  };
  app.on('graph', showGraph);
  app.on('scene', showGraph);
  app.on('refresh', () => card?.refresh());

  // What is under the pointer
  const describe = (p) => {
    const box = $('hoverCard'), { viewer } = app;
    const show = p && p.particle >= 0 && !$('overlayCanvas').classList.contains('is-dragging');
    box.hidden = !show;
    if (!show) return;
    const i = p.particle, { positions } = viewer, values = viewer.table && viewer.values();
    const rows = [['', [0, 1, 2].slice(0, isFlat(app.scene) ? 2 : 3).map((k) => format(positions[3 * i + k])).join(', ')]];
    if (values && viewer.scale.quantity) rows.unshift([viewer.scale.quantity.label.toLowerCase(), format(viewer.scale.quantity.half ? values[i] / 2 : values[i])]);
    if (hasTwoTypes(app.scene)) rows.unshift(['', `type ${viewer.fixed.types[i]}`]);
    if (hasChains(app.scene)) rows.unshift(['', `chain ${viewer.fixed.molecules[i]}`]);
    box.replaceChildren(h('div', { class: 'hover-card__title' }, `Particle ${i}`), ...rows.map(([name, text]) => h('div', {}, h('strong', {}, text), ` ${name}`)));
    const { width, height } = viewer.camera;
    box.style.left = `${p.sx + 18 + box.offsetWidth > width ? p.sx - 14 - box.offsetWidth : p.sx + 18}px`;
    box.style.top = `${Math.min(height - box.offsetHeight - 8, p.sy + 18)}px`;
  };
  app.on('hover', describe);
  app.on('refresh', () => describe(app.viewer.pointer && app.viewer.look(app.viewer.pointer.sx, app.viewer.pointer.sy)));

  // What is selected, and what can be done with it
  let shown = '';
  const inspect = () => {
    if (!app.frame) return;
    const ids = [...app.selection], p = app.frame.particle, one = ids.length === 1, flat = isFlat(app.scene);
    let title = '', rows = [];
    if (one) {
      title = `Particle ${ids[0]}`;
      if (p?.id === ids[0]) {
        const vector = (v) => v.slice(0, flat ? 2 : 3).map((x) => format(x, 2)).join(', ');
        rows = [['type', String(p.type)], ['radius', format(p.radius)], ...(p.line > 0 ? [['length', format(p.line + 2 * p.radius)]] : []), ['speed', format(p.speed)], ['force', format(p.force)], ['neighbours', String(p.neighbours)],
          ['cluster', String(p.cluster)], ...(hasChains(app.scene) ? [['chain', String(p.chain)]] : []), ['', `at (${vector(p.r)})${minimises(app.scene) ? '' : `, pointing along (${vector(p.n)})`}`]];
      }
    } else if (ids.length > 1) {
      const { types, molecules } = app.viewer.fixed;
      title = `${ids.length} particles`;
      if (hasTwoTypes(app.scene)) rows.push(['type 1', String(ids.filter((i) => types[i] === 1).length)], ['type 2', String(ids.filter((i) => types[i] === 2).length)]);
      if (hasChains(app.scene)) rows.push(['chains', String(new Set(ids.map((i) => molecules[i])).size)]);
    }
    const every = (what) => ids.length > 0 && ids.every((i) => app[what].has(i));
    const actions = title ? [
      ['track', every('tracked') ? 'Do not track' : 'Track', () => app.mark('tracked')],
      ['label', every('labelled') ? 'Remove label' : 'Label', () => app.mark('labelled')],
      ['hide', 'Hide', () => app.mark('hidden')],
      ['only', 'Hide the others', () => app.isolate()],
      ...(one ? [['follow', app.followed === ids[0] ? 'Do not follow' : 'Follow', () => app.follow(ids[0])]] : []),
      ...(hasChains(app.scene) ? [['chain', one ? 'Whole chain' : 'Whole chains', () => app.selectChains()]] : []),
    ] : [];
    const what = `${title}|${actions.map((a) => a[1])}`, box = $('inspector');
    const list = () => h('dl', {}, ...rows.flatMap(([name, value]) => (name ? [h('dt', {}, name), h('dd', {}, value)] : [h('dd', { class: 'inspector__wide' }, value)])));
    if (what === shown) {                            // only the numbers have changed; leave the buttons alone
      box.querySelector('dl')?.replaceWith(list());
      return;
    }
    shown = what;
    box.replaceChildren(...(title ? [h('div', { class: 'inspector' },
      h('div', { class: 'inspector__head' }, h('strong', {}, title),
        h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Clear the selection', onclick: () => app.select() }, '×')),
      list(),
      h('div', { class: 'inspector__actions' }, ...actions.map(([name, label, onclick]) =>
        h('button', { type: 'button', class: 'button', onclick }, h('span', { html: icon(name, 15) }), label))))] : []));
  };
  app.on('refresh', inspect);
  app.on('selection', inspect);
}

function keys(app) {
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.target.closest('input, select, textarea')) return;
    const actions = {
      ' ': () => app.toggle(),
      '.': () => app.step(),
      0: () => app.viewer.fit(),
      '+': () => app.viewer.zoom(1.2),
      '=': () => app.viewer.zoom(1.2),
      '-': () => app.viewer.zoom(1 / 1.2),
      // One thing at a time: a loop that is being drawn, an open drawer, the tool, the selection
      Escape: () => app.tool.cancel?.() || app.closeCard() || app.sidebar.closeDrawer() || (app.tool !== app.tools[0] ? app.useTool(app.tools[0]) : app.select()),
    };
    const tool = app.tools.find((t) => t?.key === event.key.toLowerCase());
    const action = actions[event.key] ?? (tool && (() => app.useTool(tool))) ?? app.switches.find((s) => s.key === event.key.toLowerCase())?.act;
    if (!action || (event.key === ' ' && event.target.closest('button'))) return;
    event.preventDefault();
    action();
    app.viewer.invalidate();
  });
}

try {
  const app = start();
  await app.engine.ready;
  await app.openExample(new URL(location.href).searchParams.get('example'));
} catch (error) {
  console.error(error);
  const box = $('notice');
  box.hidden = false;
  box.classList.add('is-problem');
  box.textContent = `The page could not start. ${error.message}`;
}
