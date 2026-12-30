// A scene is everything needed to set up the page: system, forces, activity, dynamics, view.
// Examples, saved files and the page itself all use this one format.
//
// Lengths are in units of the diameter of a particle of type 1.

import { SURFACES } from './surfaces.js';

export const FORMAT = 'websamos-scene';
export const VERSION = 1;

export function defaultScene() {
  return {
    format: FORMAT,
    version: VERSION,
    id: 'free',
    label: 'Free exploration',
    system: {
      space: 'plane', particles: 800, packing: 0.5, start: 'random', directors: 'random', seed: 1,
      // Particles of type 2: how many of all, and their size. spread: random differences in size.
      fraction: 0, sizeRatio: 1, spread: 0,
      // The form of the box or surface. Only those that belong to the space are used.
      aspect: 1, thickness: 0.3, axisY: 1, axisZ: 1.6, tube: 0.4, bend: 1, waist: 0.4, waists: 1, length: 4, height: 0.35, width: 0.12, neck: 1.1,
    },
    // Chains of particles; a length of 1 means no chains.
    chains: { length: 1, bond: 'harmonic', stiffness: 100, bending: 0, tangent: true, tau: 0.1 },
    // Rods in the plane: their length with both round ends, in units of their width. 1 means round particles.
    rods: { length: 1 },
    forces: { pair: 'soft', k: 10, epsilon: 1, cutoff: 2.5, coulomb: 0, opposite: false, gravity: 0 },
    // force: strength of self-propulsion of type 1 and 2. tau: mean time between reversals if the activity is nematic.
    activity: { force: 1, force2: 0, kind: 'polar', tau: 1, Dr: 0.1 },
    alignment: { pair: 'none', J: 1, range: 1.2, self: 'none', tau: 1, normalise: true },
    // speed and noise belong to the Vicsek model: v0, and the width η of the noise.
    dynamics: { integrator: 'brownian', dt: 0.01, mobility: 1, temperature: 0, gamma: 1, speed: 1, noise: 0.2, stepsPerFrame: 10 },
    view: {
      colour: 'type', map: 'viridis', shape: 'balls', caps: true, directors: false, velocities: false, arrows: 1, opacity: 1, opacity2: 1, others: 1, size: 1, bonds: true,
      surface: 0.35, surfaceColour: 'plain', grid: true, box: true, fog: 0.3, perspective: true, spin: false, copies: false,
      trails: 'chosen', memory: 100, labels: 'chosen', show1: true, show2: true, slice: 'none', cutLow: 0, cutHigh: 1,
      graph: 'none', background: 'paper',
    },
  };
}

// Limits of every number. The controls use them, and so does the check of a loaded file.
export const LIMITS = {
  system: {
    particles: [2, 20000], packing: [0.001, 3], seed: [0, 1000000], fraction: [0, 1], sizeRatio: [0.3, 3], spread: [0, 0.4],
    aspect: [0.1, 10], thickness: [0.02, 5], axisY: [0.2, 5], axisZ: [0.2, 5], tube: [0.05, 0.95], bend: [0.05, 2.5], waist: [0, 0.9], waists: [1, 10],
    length: [0.5, 50], height: [0, 2], width: [0.02, 0.2], neck: [1.01, 5],
  },
  chains: { length: [1, 200], stiffness: [0, 10000], bending: [0, 1000], tau: [0.001, 1000] },
  rods: { length: [1, 15] },
  forces: { k: [0, 10000], epsilon: [0, 1000], cutoff: [1.13, 5], coulomb: [0, 1000], gravity: [-100, 100] },
  activity: { force: [-1000, 1000], force2: [-1000, 1000], tau: [0.001, 100000], Dr: [0, 1000] },
  alignment: { J: [-1000, 1000], range: [0.5, 5], tau: [0.001, 100000] },
  dynamics: { dt: [0.000001, 1], mobility: [0.0001, 1000], temperature: [0, 1000], gamma: [0, 1000], speed: [0.0001, 100], noise: [0, 1000], stepsPerFrame: [1, 1000] },
  view: { opacity: [0, 1], opacity2: [0, 1], others: [0, 1], arrows: [0.05, 20], size: [0.1, 2], surface: [0, 1], fog: [0, 1], memory: [2, 1000], cutLow: [0, 1], cutHigh: [0, 1] },
};
const WHOLE = { system: ['particles', 'seed', 'waists'], chains: ['length'], dynamics: ['stepsPerFrame'], view: ['memory'] };

export const SPACES = [
  ['plane', 'Flat, periodic'], ['disc', 'Flat, in a round box'], ['bulk', 'Three-dimensional, periodic'], ['slab', 'Three-dimensional, between walls'],
  ...Object.entries(SURFACES).map(([key, { label }]) => [key, label]),
];

const CHOICES = {
  system: { space: SPACES.map(([key]) => key), start: ['random', 'lattice'], directors: ['random', 'aligned'] },
  chains: { bond: ['harmonic', 'fene'] },
  forces: { pair: ['none', 'soft', 'wca', 'lj'] },
  activity: { kind: ['polar', 'nematic'] },
  alignment: { pair: ['none', 'polar', 'nematic'], self: ['none', 'polar', 'nematic'] },
  dynamics: { integrator: ['brownian', 'nvt', 'fire', 'vicsek'] },
  view: {
    colour: ['plain', 'type', 'direction', 'axis', 'speed', 'force', 'neighbours', 'order', 'nematic', 'hexatic', 'cluster', 'chain', 'height'],
    shape: ['balls', 'arrows'], surfaceColour: ['plain', 'gauss', 'mean'], map: ['viridis', 'blues'], trails: ['none', 'chosen', 'all'], labels: ['none', 'chosen', 'all'],
    slice: ['none', 'x', 'y', 'z'],
    graph: ['none', 'polar', 'nematic', 'rotation', 'cluster', 'msd', 'energy', 'temperature', 'force', 'pairs'],
    background: ['paper', 'white', 'black'],
  },
};

export const GROUPS = ['system', 'chains', 'rods', 'forces', 'activity', 'alignment', 'dynamics', 'view'];
export const clone = (value) => JSON.parse(JSON.stringify(value));

/** Fill a partial scene up with defaults and check it. Throws with a reason the user can read. */
export function readScene(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('This file does not contain a scene.');
  if (source.format !== FORMAT) throw new Error(`This is not a ${FORMAT} file.`);
  if (source.version !== VERSION) throw new Error(`Version ${source.version} of the scene format is not supported.`);
  const scene = defaultScene();
  for (const key of ['id', 'label']) if (typeof source[key] === 'string') scene[key] = source[key].slice(0, 120);
  for (const group of GROUPS) {
    let given = source[group] ?? {};
    if (typeof given !== 'object') throw new Error(`"${group}" is not a group of settings.`);
    // Until December 2026 only one thing at a time could show directions, and its name was stored.
    if (group === 'view' && typeof given.directors === 'string') given = { ...given, caps: given.directors === 'mark', directors: given.directors === 'arrows', velocities: given.directors === 'velocity' };
    for (const [key, value] of Object.entries(given)) {
      if (!Object.hasOwn(scene[group], key)) throw new Error(`Unknown setting: ${group}.${key}`);
      const expected = typeof scene[group][key];
      if (typeof value !== expected) throw new Error(`${group}.${key} should be a ${expected}.`);
      const limits = LIMITS[group]?.[key];
      if (limits && !(value >= limits[0] && value <= limits[1])) throw new Error(`${group}.${key} must be between ${limits[0]} and ${limits[1]}.`);
      if (WHOLE[group]?.includes(key) && !Number.isInteger(value)) throw new Error(`${group}.${key} must be a whole number.`);
      const choices = CHOICES[group]?.[key];
      if (choices && !choices.includes(value)) throw new Error(`${group}.${key} must be one of: ${choices.join(', ')}.`);
      scene[group][key] = value;
    }
  }
  return scene;
}

// What a scene means

/** Everything lies in the plane z = 0. */
export const isFlat = ({ system }) => ['plane', 'disc'].includes(system.space);
/** Particles move in two directions: in the plane or on a curved surface. */
export const isSurface = ({ system }) => !['bulk', 'slab'].includes(system.space);
export const hasTwoTypes = ({ system }) => system.fraction > 0 && system.fraction < 1;
export const hasChains = ({ chains }) => chains.length > 1;
/** SAMoS has rods in the plane. Chains and particles elsewhere are made of round particles. */
export const hasRods = ({ system, chains, rods }) => system.space === 'plane' && chains.length === 1 && rods.length > 1;
export const minimises = ({ dynamics }) => dynamics.integrator === 'fire';
/** In the Vicsek model particles take the mean direction of their neighbours in every step. They have a speed and no force of self-propulsion. */
export const isVicsek = ({ dynamics }) => dynamics.integrator === 'vicsek';
/** Can the particles turn? In three dimensions SAMoS turns them only together with Brownian motion. */
export const canTurn = (scene) => !minimises(scene) && (isSurface(scene) || scene.dynamics.integrator === 'brownian');
/** Particles closer than this many mean diameters belong to one cluster: they push each other, or attract each other strongly. */
export const touching = ({ forces }) => ({ soft: 1, wca: 1.12, lj: 1.3 })[forces.pair] ?? 1.15;
/** The speed of a particle that is alone. 0 if particles do not push themselves. */
export const freeSpeed = (scene) => {
  if (isVicsek(scene)) return scene.dynamics.speed;
  const { activity, dynamics } = scene, force = Math.max(Math.abs(activity.force), hasTwoTypes(scene) ? Math.abs(activity.force2) : 0);
  return isActive(scene) ? force * (dynamics.integrator === 'nvt' ? 1 / Math.max(1e-9, dynamics.gamma) : dynamics.mobility) : 0;
};
/** Do particles push themselves with a force? */
export const isActive = (scene) => canTurn(scene) && !isVicsek(scene) && (scene.activity.force !== 0 || (hasTwoTypes(scene) && scene.activity.force2 !== 0));
