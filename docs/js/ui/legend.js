// The colour bar on the picture, and the same bar in an exported picture.

import { hasTwoTypes, isActive, isVicsek } from '../scene.js';
import { axesColour, shownQuantity, unpack, usesAxesColours } from '../view/colour.js';
import { $, format, h } from './dom.js';

/** Names of the two types, if there are two */
function typeNames(scene) {
  if (!hasTwoTypes(scene)) return null;
  const { force, force2 } = scene.activity, one = isActive(scene) && (force === 0) !== (force2 === 0);
  return one ? [force ? 'active' : 'passive', force2 ? 'active' : 'passive'] : ['type 1', 'type 2'];
}

/** What is coloured at the moment, with its separate colours as [colour, name], or null */
function active(app) {
  const { viewer, scene } = app, quantity = shownQuantity(scene);
  if (!quantity || quantity.chains) return null;
  if (quantity.types) {
    const names = typeNames(scene);
    return names && { quantity: { label: 'Particles' }, swatches: names.map((name, i) => [viewer.theme.types[i], name]) };
  }
  if (usesAxesColours(scene, quantity)) return { quantity: { label: quantity.half ? 'Axis along' : 'Direction along' }, swatches: 'xyz'.split('').map((name, k) => [axesColour(...[0, 1, 2].map((i) => +(i === k)), quantity.half), name]) };
  if (!viewer.table) return null;
  const { scale, table } = viewer;
  return { quantity, scale, table, swatches: scale.steps?.map(([value, name]) => [scale.colour(value, table), name]) };
}

/** The same for the colours of the surface */
function surface({ viewer: { painted } }) {
  if (!painted) return null;
  const { quantity, scale, table, beyond, everywhere } = painted;
  return { quantity, scale, table, beyond, swatches: everywhere === null ? undefined : [[scale.colour(everywhere, table), Math.abs(everywhere) < 1e-3 * scale.high ? 'zero everywhere' : `${format(everywhere)} everywhere`]] };
}

const gradient = (colours) => `linear-gradient(to right, ${Array.from({ length: 17 }, (_, i) => unpack(colours[Math.min(255, i * 16)])).join(', ')})`;

function labels({ quantity, scale, beyond }) {
  if (quantity.cyclic) return quantity.cyclic;
  return [`${beyond ? '≤ ' : ''}${format(scale.low)}`, scale.centre === undefined ? '' : format(scale.centre), `${beyond ? '≥ ' : ''}${format(scale.high)}`];
}

/** The kinds of arrows on the picture, as [colour, name] */
const arrows = ({ viewer: { theme }, scene: { view } }) => [...(view.directors ? [[theme.ink(1), 'director']] : []), ...(view.velocities ? [[theme.fast(1), 'velocity']] : [])];
const arrowKey = (list) => list.length > 0 && h('div', { class: 'legend__arrows' }, ...list.map(([colour, name]) =>
  h('span', { html: `<svg viewBox="0 0 20 8" aria-hidden="true"><path d="M0 4 H14" stroke="${colour}" stroke-width="2"/><path d="M12 0.5 L20 4 L12 7.5 Z" fill="${colour}"/></svg>${name}` })));

function scaleOf(item) {
  const { quantity, table, swatches } = item;
  const title = h('div', { class: 'legend__title' }, quantity.label, quantity.symbol && h('span', {}, ` ${quantity.symbol}`));
  if (swatches) return [title, h('div', { class: 'legend__steps' }, ...swatches.map(([colour, name]) => h('div', {}, h('i', { style: `background:${unpack(colour)}` }), name)))];
  return [title, h('div', { class: 'legend__bar', style: `background:${gradient(table)}` }),
    h('div', { class: 'legend__labels' }, ...labels(item).map((text) => h('span', {}, text))),
    quantity.below && h('div', { class: 'legend__words' }, h('span', {}, quantity.below), h('span', {}, quantity.above))];
}

export function updateLegends(app) {
  const item = active(app), under = surface(app), key = arrowKey(arrows(app));
  $('legends').replaceChildren(...[
    (item || key) && h('div', { class: 'legend' }, ...(item ? scaleOf(item) : []), key),
    under && h('div', { class: 'legend' }, ...scaleOf(under)),
  ].filter(Boolean));
}

/** Draw the legend and a line of text with the main settings into an exported picture. */
export function drawLegends(ink, app, canvas, ratio) {
  const css = getComputedStyle(document.documentElement), font = css.getPropertyValue('--font-sans').trim(), { theme } = app.viewer;
  ink.save();
  ink.scale(ratio, ratio);
  const width = canvas.width / ratio, height = canvas.height / ratio;
  const box = (x, top, w, tall) => {
    ink.fillStyle = theme.paper(0.88);
    ink.beginPath();
    ink.roundRect(x, top, w, tall, 6);
    ink.fill();
    ink.fillStyle = theme.ink(1);
  };
  ink.textBaseline = 'top';
  let next = 12;                                      // where the next box begins
  const bar = (item) => {
    const { quantity, scale, table, swatches } = item, top = next - 12;
    next += 58;
    box(12, top + 12, 200, 52);
    ink.font = `600 12px ${font}`;
    ink.textAlign = 'left';
    ink.fillText(quantity.power ? `${quantity.label} ${quantity.symbol}` : quantity.label, 22, top + 19);
    const bars = swatches ? swatches.map(([colour]) => colour) : Array.from({ length: 180 }, (_, i) => scale.colour(scale.low + ((i + 0.5) / 180) * (scale.high - scale.low), table));
    bars.forEach((colour, i) => {
      ink.fillStyle = unpack(colour);
      ink.fillRect(22 + (i * 180) / bars.length, top + 36, 180 / bars.length + 0.5, 9);
    });
    ink.fillStyle = theme.ink(1);
    ink.font = `11px ${font}`;
    const marks = swatches ? swatches.map(([, name]) => name) : labels(item);
    marks.forEach((mark, i) => {
      ink.textAlign = swatches ? 'center' : i === 0 ? 'left' : i === marks.length - 1 ? 'right' : 'center';
      ink.fillText(mark, swatches ? 22 + (180 * (i + 0.5)) / marks.length : 22 + (180 * i) / (marks.length - 1), top + 49);
    });
  };
  const item = active(app), under = surface(app), kinds = arrows(app);
  if (item) bar(item);
  if (kinds.length) {
    const top = next;
    next += 28;
    ink.font = `11px ${font}`;
    ink.textAlign = 'left';
    box(12, top, 200, 22);
    kinds.forEach(([colour, name], i) => {
      const x = 22 + 90 * i, y = top + 11;
      ink.fillStyle = ink.strokeStyle = colour;
      ink.lineWidth = 2;
      ink.beginPath(); ink.moveTo(x, y); ink.lineTo(x + 14, y); ink.stroke();
      ink.beginPath(); ink.moveTo(x + 12, y - 3.5); ink.lineTo(x + 20, y); ink.lineTo(x + 12, y + 3.5); ink.fill();
      ink.fillStyle = theme.ink(1);
      ink.fillText(name, x + 26, top + 6);
    });
  }
  if (under) bar(under);
  const { system, activity, dynamics } = app.scene, s = app.frame.status;
  const line = [`SAMoS Explorer · ${s.particles} particles · φ = ${system.packing}`, ...(isActive(app.scene) ? [`F = ${activity.force}`, `Dᵣ = ${activity.Dr}`] : isVicsek(app.scene) ? [`v₀ = ${dynamics.speed}`, `η = ${dynamics.noise}`] : []),
    ...(['brownian', 'nvt'].includes(dynamics.integrator) ? [`T = ${dynamics.temperature}`] : []), `t = ${s.time.toFixed(1)}`].join(' · ');
  ink.font = `11px ${font}`;
  ink.textAlign = 'left';
  const w = ink.measureText(line).width;
  box(width - w - 28, height - 32, w + 16, 22);
  ink.fillText(line, width - w - 20, height - 26);
  ink.restore();
}
